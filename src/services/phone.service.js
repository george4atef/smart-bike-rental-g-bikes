/**
 * Phone verification (US-02): a 6-digit code, valid for 10 minutes.
 *
 * There is no SMS provider in this project, so the code is returned in the
 * response when NODE_ENV is not 'production'. A real deployment would send
 * it by SMS instead and never return it.
 */
const crypto = require('crypto');
const pool = require('../config/db');
const HttpError = require('../utils/httpError');

const VALID_MINUTES = 10;

/** Is this account's phone verified? */
async function status(userId) {
  const { rows } = await pool.query(
    'SELECT phone_number, is_phone_verified FROM users WHERE user_id = $1',
    [userId],
  );
  if (!rows[0]) throw new HttpError(404, 'User not found');
  return { phone_number: rows[0].phone_number, is_phone_verified: rows[0].is_phone_verified };
}

/** Create a code for the account's phone number. */
async function sendCode(userId) {
  const user = await status(userId);
  if (!user.phone_number) throw new HttpError(400, 'Add a phone number to your profile first');
  if (user.is_phone_verified) throw new HttpError(409, 'Your phone is already verified');

  const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
  await pool.query(
    `INSERT INTO phone_verifications (user_id, code, sent_at, expires_at)
     VALUES ($1, $2, NOW(), NOW() + make_interval(mins => $3))`,
    [userId, code, VALID_MINUTES],
  );
  const out = { sent_to: user.phone_number, expires_in_minutes: VALID_MINUTES };
  if (process.env.NODE_ENV !== 'production') out.demo_code = code;
  return out;
}

/** Check a code. The newest unused code is the only one that counts. */
async function verify(userId, code) {
  if (!/^[0-9]{6}$/.test(String(code ?? ''))) throw new HttpError(400, 'code must be 6 digits');

  const row = (
    await pool.query(
      `SELECT phone_verification_id, code, expires_at > NOW() AS fresh
       FROM phone_verifications
       WHERE user_id = $1 AND verified_at IS NULL
       ORDER BY sent_at DESC, phone_verification_id DESC LIMIT 1`,
      [userId],
    )
  ).rows[0];
  if (!row) throw new HttpError(400, 'Ask for a code first');
  if (!row.fresh) throw new HttpError(400, 'That code has expired. Ask for a new one.');

  const a = Buffer.from(row.code);
  const b = Buffer.from(String(code));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new HttpError(400, 'Wrong code');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(
      'UPDATE phone_verifications SET verified_at = NOW() WHERE phone_verification_id = $1',
      [row.phone_verification_id],
    );
    await client.query('UPDATE users SET is_phone_verified = TRUE WHERE user_id = $1', [userId]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  return { is_phone_verified: true };
}

module.exports = { status, sendCode, verify };
