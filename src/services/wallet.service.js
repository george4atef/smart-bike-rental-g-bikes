/**
 * The rider's wallet: balance, top-ups, and settling an unpaid ride.
 *
 * Why the "pay" part matters: a ride ends 'unpaid' when the balance does not
 * cover the fare, and US-13 then blocks the rider from unlocking anything
 * else. Without a way to pay, that rider is stuck for good. payRental is the
 * way out.
 *
 * Every money movement writes a wallet_transactions row in the same
 * transaction that changes the balance, so the ledger and the balance can
 * never disagree.
 */
const pool = require('../config/db');
const HttpError = require('../utils/httpError');

// wallet_transactions has CHECK (payment_method = 'visa'), lower case, and
// CHECK (card_last_four ~ '^[0-9]{4}$'). US-10: top-ups are Visa only.
const CARD_LAST_FOUR = /^[0-9]{4}$/;

// A sanity ceiling, so a mistyped amount cannot create a fortune. The column
// is NUMERIC(10,2), so anything near its limit would fail anyway.
const MAX_TOP_UP = 10000;

/** The signed-in rider's wallet. */
async function getWallet(userId) {
  const { rows } = await pool.query(
    `SELECT wallet_id, balance::float AS balance, updated_at
     FROM wallets WHERE user_id = $1`,
    [userId],
  );
  if (!rows[0]) throw new HttpError(404, 'No wallet for this account');
  return rows[0];
}

/** The rider's own ledger, newest first. */
async function listTransactions(userId) {
  const { rows } = await pool.query(
    `SELECT wt.wallet_transaction_id, wt.transaction_type, wt.amount::float AS amount,
            wt.payment_method, wt.card_last_four, wt.rental_id, wt.reservation_id,
            wt.created_at
     FROM wallet_transactions wt
     JOIN wallets w ON w.wallet_id = wt.wallet_id
     WHERE w.user_id = $1
     ORDER BY wt.created_at DESC, wt.wallet_transaction_id DESC`,
    [userId],
  );
  return rows;
}

/**
 * Top up the wallet with a Visa card (US-10).
 *
 * Only the last four digits are accepted, and they are all that is stored:
 * a full card number must never reach this API.
 *
 * @throws {HttpError} 400 on a bad amount or card, 404 if there is no wallet
 */
async function topUp(userId, { amount, card_last_four }) {
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0) {
    throw new HttpError(400, 'amount must be a positive number');
  }
  if (Math.round(value * 100) / 100 !== value) {
    throw new HttpError(400, 'amount cannot have more than two decimal places');
  }
  if (value > MAX_TOP_UP) {
    throw new HttpError(400, `amount cannot exceed ${MAX_TOP_UP}`);
  }
  if (!CARD_LAST_FOUR.test(String(card_last_four ?? ''))) {
    throw new HttpError(400, 'card_last_four must be exactly four digits');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const wallet = (
      await client.query('SELECT wallet_id FROM wallets WHERE user_id = $1 FOR UPDATE', [
        userId,
      ])
    ).rows[0];
    if (!wallet) throw new HttpError(404, 'No wallet for this account');

    const { rows } = await client.query(
      `UPDATE wallets SET balance = balance + $2, updated_at = NOW()
       WHERE wallet_id = $1
       RETURNING wallet_id, balance::float AS balance, updated_at`,
      [wallet.wallet_id, value],
    );

    // The compound CHECK on this table requires exactly this shape for a
    // top_up: payment_method and card_last_four set, both id columns null.
    await client.query(
      `INSERT INTO wallet_transactions
         (wallet_id, transaction_type, amount, payment_method, card_last_four)
       VALUES ($1, 'top_up', $2, 'visa', $3)`,
      [wallet.wallet_id, value, String(card_last_four)],
    );

    await client.query('COMMIT');
    return rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Settle an unpaid ride from the wallet (US-12, and the way out of US-13).
 *
 * The rental row and the wallet row are both locked for the transaction, so
 * two taps on "pay" cannot charge twice.
 *
 * @throws {HttpError} 400 if the ride is not finished, 402 if the balance is
 *                     short, 403 if it is not the caller's ride,
 *                     404 unknown, 409 if it is already paid
 */
async function payRental(userId, rentalId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const rental = (
      await client.query('SELECT * FROM rentals WHERE rental_id = $1 FOR UPDATE', [
        rentalId,
      ])
    ).rows[0];
    if (!rental) throw new HttpError(404, 'Rental not found');
    if (rental.user_id !== userId) throw new HttpError(403, 'This is not your rental');
    if (!rental.docked_at) throw new HttpError(400, 'This ride has not ended yet');
    if (rental.payment_status === 'paid') {
      throw new HttpError(409, 'This ride is already paid');
    }

    const cost = Number(rental.total_cost ?? 0);

    const wallet = (
      await client.query('SELECT * FROM wallets WHERE user_id = $1 FOR UPDATE', [userId])
    ).rows[0];
    if (!wallet) throw new HttpError(404, 'No wallet for this account');

    if (Number(wallet.balance) < cost) {
      // 402 Payment Required: the request is valid, the money is not there.
      throw new HttpError(
        402,
        `Balance is ${Number(wallet.balance).toFixed(2)} but the fare is ${cost.toFixed(2)}. Top up first.`,
      );
    }

    if (cost > 0) {
      await client.query(
        'UPDATE wallets SET balance = balance - $2, updated_at = NOW() WHERE wallet_id = $1',
        [wallet.wallet_id, cost],
      );
      // A rental_charge row must carry rental_id and no card details.
      await client.query(
        `INSERT INTO wallet_transactions (wallet_id, transaction_type, amount, rental_id)
         VALUES ($1, 'rental_charge', $2, $3)`,
        [wallet.wallet_id, cost, rentalId],
      );
    }

    const { rows } = await client.query(
      `UPDATE rentals SET payment_status = 'paid' WHERE rental_id = $1
       RETURNING rental_id, total_cost::float AS total_cost, payment_status`,
      [rentalId],
    );

    const balance = (
      await client.query('SELECT balance::float AS balance FROM wallets WHERE wallet_id = $1', [
        wallet.wallet_id,
      ])
    ).rows[0];

    await client.query('COMMIT');
    return { rental: rows[0], balance: balance.balance };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/** Every ride of the rider's that is still unpaid, and what they owe. */
async function unpaidRentals(userId) {
  const { rows } = await pool.query(
    `SELECT rental_id, bike_id, unlocked_at, docked_at, total_cost::float AS total_cost
     FROM rentals
     WHERE user_id = $1 AND payment_status = 'unpaid'
     ORDER BY docked_at DESC`,
    [userId],
  );
  const total = rows.reduce((sum, r) => sum + Number(r.total_cost || 0), 0);
  return { unpaid_rides: rows, amount_due: Math.round(total * 100) / 100 };
}

module.exports = { getWallet, listTransactions, topUp, payRental, unpaidRentals };
