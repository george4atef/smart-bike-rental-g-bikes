/**
 * Reservations (US-16, US-17, US-18): a paid 15-minute hold on a bike.
 *
 * US-16  the rider reserves an available bike and the reservation fee of the
 *        current pricing rule is taken from the wallet.
 * US-17  while the hold is active nobody else can unlock that bike; the
 *        holder unlocks it as usual and the reservation becomes 'used'.
 * US-18  the rider can cancel and gets the fee back. A hold that runs out is
 *        'expired' and the fee is kept. (The refund policy is an assumption:
 *        the database design only says a refund transaction exists.)
 *
 * Expiry is applied lazily by expireStale(), called before anything reads or
 * changes a bike, and also on a timer in server.js, so a bike never stays
 * held after its time is up.
 */
const pool = require('../config/db');
const HttpError = require('../utils/httpError');

const HOLD_MINUTES = 15;

/** Free every bike whose hold has run out. `q` is a pool or a client. */
async function expireStale(q = pool) {
  await q.query(
    `WITH gone AS (
       UPDATE reservations SET status = 'expired'
       WHERE status = 'active' AND expires_at <= NOW()
       RETURNING bike_id)
     UPDATE bikes SET status = 'AVAILABLE'
     WHERE status = 'RESERVED' AND bike_id IN (SELECT bike_id FROM gone)`,
  );
}

const SELECT_ONE = `
  SELECT r.reservation_id, r.bike_id, b.model, s.name AS station_name,
         r.status, r.reserved_at, r.expires_at,
         GREATEST(0, EXTRACT(EPOCH FROM (r.expires_at - NOW())))::int AS seconds_left,
         pr.reservation_fee::float AS fee
  FROM reservations r
  JOIN bikes b ON b.bike_id = r.bike_id
  LEFT JOIN stations s ON s.station_id = b.station_id
  JOIN pricing_rules pr ON pr.pricing_rule_id = r.pricing_rule_id`;

/** The rider's active hold, or null. */
async function active(userId) {
  await expireStale();
  const { rows } = await pool.query(
    `${SELECT_ONE} WHERE r.user_id = $1 AND r.status = 'active'`,
    [userId],
  );
  return rows[0] || null;
}

/** The rider's reservations, newest first. */
async function history(userId) {
  await expireStale();
  const { rows } = await pool.query(
    `${SELECT_ONE} WHERE r.user_id = $1 ORDER BY r.reserved_at DESC LIMIT 20`,
    [userId],
  );
  return rows;
}

/**
 * Reserve a bike (US-16).
 * @throws {HttpError} 400 no bike_id, 402 balance short, 404 unknown bike,
 *                     409 bike not available / rider already holds or rides / unpaid ride
 */
async function reserve(userId, bikeId) {
  if (!bikeId) throw new HttpError(400, 'bike_id is required');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await expireStale(client);

    const bike = (
      await client.query('SELECT * FROM bikes WHERE bike_id = $1 FOR UPDATE', [bikeId])
    ).rows[0];
    if (!bike) throw new HttpError(404, 'Bike not found');
    if (bike.status !== 'AVAILABLE') throw new HttpError(409, `Bike is ${bike.status}`);

    const holds = await client.query(
      `SELECT 1 FROM reservations WHERE user_id = $1 AND status = 'active'`,
      [userId],
    );
    if (holds.rowCount) throw new HttpError(409, 'You already have a reserved bike');

    const riding = await client.query(
      'SELECT 1 FROM rentals WHERE user_id = $1 AND docked_at IS NULL',
      [userId],
    );
    if (riding.rowCount) throw new HttpError(409, 'You already have an active rental');

    const unpaid = await client.query(
      `SELECT 1 FROM rentals WHERE user_id = $1 AND payment_status = 'unpaid'`,
      [userId],
    );
    if (unpaid.rowCount) {
      throw new HttpError(409, 'You have an unpaid ride. Settle it before reserving.');
    }

    const rule = (
      await client.query(
        'SELECT pricing_rule_id, reservation_fee FROM pricing_rules ORDER BY effective_from DESC LIMIT 1',
      )
    ).rows[0];
    if (!rule) throw new HttpError(409, 'No pricing rule is set yet');
    const fee = Number(rule.reservation_fee);

    const wallet = (
      await client.query('SELECT * FROM wallets WHERE user_id = $1 FOR UPDATE', [userId])
    ).rows[0];
    if (!wallet) throw new HttpError(404, 'No wallet for this account');
    if (Number(wallet.balance) < fee) {
      throw new HttpError(
        402,
        `Reserving costs ${fee.toFixed(2)} but your balance is ${Number(wallet.balance).toFixed(2)}. Top up first.`,
      );
    }

    const created = (
      await client.query(
        `INSERT INTO reservations (user_id, bike_id, pricing_rule_id, reserved_at, expires_at)
         VALUES ($1, $2, $3, NOW(), NOW() + make_interval(mins => $4))
         RETURNING reservation_id`,
        [userId, bikeId, rule.pricing_rule_id, HOLD_MINUTES],
      )
    ).rows[0];

    await client.query(`UPDATE bikes SET status = 'RESERVED' WHERE bike_id = $1`, [bikeId]);

    if (fee > 0) {
      await client.query(
        'UPDATE wallets SET balance = balance - $2, updated_at = NOW() WHERE wallet_id = $1',
        [wallet.wallet_id, fee],
      );
      await client.query(
        `INSERT INTO wallet_transactions (wallet_id, transaction_type, amount, reservation_id)
         VALUES ($1, 'reservation_fee', $2, $3)`,
        [wallet.wallet_id, fee, created.reservation_id],
      );
    }

    await client.query('COMMIT');
    return active(userId);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Cancel an active hold and refund the fee (US-18).
 * @throws {HttpError} 403 not the rider's, 404 unknown, 409 not active
 */
async function cancel(userId, reservationId) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await expireStale(client);

    const res = (
      await client.query('SELECT * FROM reservations WHERE reservation_id = $1 FOR UPDATE', [
        reservationId,
      ])
    ).rows[0];
    if (!res) throw new HttpError(404, 'Reservation not found');
    if (res.user_id !== userId) throw new HttpError(403, 'This is not your reservation');
    if (res.status !== 'active') throw new HttpError(409, `This reservation is ${res.status}`);

    const fee = Number(
      (
        await client.query('SELECT reservation_fee FROM pricing_rules WHERE pricing_rule_id = $1', [
          res.pricing_rule_id,
        ])
      ).rows[0].reservation_fee,
    );

    await client.query(`UPDATE reservations SET status = 'cancelled' WHERE reservation_id = $1`, [
      reservationId,
    ]);
    await client.query(`UPDATE bikes SET status = 'AVAILABLE' WHERE bike_id = $1`, [res.bike_id]);

    let balance = null;
    if (fee > 0) {
      const wallet = (
        await client.query('SELECT * FROM wallets WHERE user_id = $1 FOR UPDATE', [userId])
      ).rows[0];
      balance = (
        await client.query(
          `UPDATE wallets SET balance = balance + $2, updated_at = NOW()
           WHERE wallet_id = $1 RETURNING balance::float AS balance`,
          [wallet.wallet_id, fee],
        )
      ).rows[0].balance;
      await client.query(
        `INSERT INTO wallet_transactions (wallet_id, transaction_type, amount, reservation_id)
         VALUES ($1, 'reservation_refund', $2, $3)`,
        [wallet.wallet_id, fee, reservationId],
      );
    }

    await client.query('COMMIT');
    return { reservation_id: reservationId, status: 'cancelled', refunded: fee, balance };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { HOLD_MINUTES, expireStale, active, history, reserve, cancel };
