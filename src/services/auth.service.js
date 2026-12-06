/**
 * Everything the /api/auth endpoints do to the database.
 *
 * The router stays thin: it reads the request, calls one function here, and
 * sends back whatever is returned. All SQL and all rules live in this file,
 * which is what lets the same logic be reused (and tested) without Express.
 *
 * Errors are thrown as HttpError, never written to `res`. middleware/
 * errorHandler.js turns them into JSON, and it already maps PostgreSQL's
 * unique-violation code (23505) to a 409, so a duplicate username or phone
 * number does not need to be checked with a SELECT first.
 */
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const pool = require('../config/db');
const HttpError = require('../utils/httpError');

// The seed hashes in schema/03_seed_data.sql are $2b$12$, so new accounts are
// hashed at the same cost to keep every row in the table comparable.
const BCRYPT_ROUNDS = 12;

// A phone code is six digits because phone_verifications.code is VARCHAR(6).
const CODE_LENGTH = 6;

// phone_verifications has CHECK (expires_at > sent_at); the seed rows use a
// ten-minute window, so new codes use the same.
const CODE_TTL_MINUTES = 10;

/** Columns that are safe to send to a client: never password_hash. */
const PUBLIC_USER_COLUMNS = `
  user_id, username, phone_number, role,
  is_phone_verified, account_status, membership_level_id, created_at
`;

/**
 * Reject input the database would reject anyway, but with a clear message.
 *
 * The CHECK constraints are the real guard. This only turns what would be a
 * confusing database error into a 400 that says which field was wrong.
 */
function assertRegistration({ username, password, phone_number }) {
  if (typeof username !== 'string' || username.trim().length < 3) {
    throw new HttpError(400, 'username must be at least 3 characters');
  }
  if (username.length > 50) {
    throw new HttpError(400, 'username must be at most 50 characters');
  }
  if (typeof password !== 'string' || password.length < 8) {
    throw new HttpError(400, 'password must be at least 8 characters');
  }
  // Egyptian numbers in the seed data are stored as +201000000001.
  if (typeof phone_number !== 'string' || !/^\+?[0-9]{10,15}$/.test(phone_number)) {
    throw new HttpError(400, 'phone_number must be 10 to 15 digits, optionally starting with +');
  }
}

/** A zero-padded numeric code, e.g. "048213". */
function generateCode() {
  const max = 10 ** CODE_LENGTH;
  return String(Math.floor(Math.random() * max)).padStart(CODE_LENGTH, '0');
}

/**
 * Insert a fresh verification code for a user (US-02).
 *
 * Takes a client rather than the pool so it can run inside the registration
 * transaction: a rider must never exist without a code to verify with.
 */
async function insertVerificationCode(client, userId) {
  const code = generateCode();

  await client.query(
    `INSERT INTO phone_verifications (user_id, code, expires_at)
     VALUES ($1, $2, NOW() + ($3 || ' minutes')::INTERVAL)`,
    [userId, code, CODE_TTL_MINUTES],
  );

  return code;
}

/**
 * Create a rider account, its wallet and its first phone code (US-01, US-02).
 *
 * All three in one transaction: every rider in the seed data owns a wallet,
 * including the unverified one, so a half-created account with no wallet is
 * not a state the rest of the system expects to meet.
 *
 * `role` is deliberately not taken from the request. An admin account is made
 * by an admin, not by anyone who can reach the public registration endpoint.
 */
async function register({ username, password, phone_number }) {
  assertRegistration({ username, password, phone_number });

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const { rows } = await client.query(
      `INSERT INTO users (username, password_hash, phone_number)
       VALUES ($1, $2, $3)
       RETURNING ${PUBLIC_USER_COLUMNS}`,
      [username.trim(), passwordHash, phone_number],
    );
    const user = rows[0];

    await client.query('INSERT INTO wallets (user_id) VALUES ($1)', [user.user_id]);
    const code = await insertVerificationCode(client, user.user_id);

    await client.query('COMMIT');
    return { user, code };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    // Always release, or the pool runs out of connections after a few errors.
    client.release();
  }
}

/** Look up a user by username, including the hash, for internal use only. */
async function findByUsername(username) {
  const { rows } = await pool.query(
    `SELECT ${PUBLIC_USER_COLUMNS}, password_hash FROM users WHERE username = $1`,
    [username],
  );
  return rows[0];
}

/**
 * Issue a new code for a rider who did not receive or already used theirs.
 *
 * Old rows are left in place: phone_verifications is the record of every code
 * sent, and verify-phone only ever looks at the newest unused one.
 */
async function resendCode(username) {
  const user = await findByUsername(username);

  // Deliberately not 404: that would confirm which usernames exist to anyone
  // who can call this endpoint.
  if (!user || user.is_phone_verified) {
    return null;
  }

  const client = await pool.connect();
  try {
    return await insertVerificationCode(client, user.user_id);
  } finally {
    client.release();
  }
}

/**
 * Confirm a phone number with the code that was sent to it (US-02).
 *
 * Only the newest unused code counts, and only before it expires, so an old
 * code that was never used cannot be replayed later.
 */
async function verifyPhone({ username, code }) {
  if (typeof username !== 'string' || typeof code !== 'string') {
    throw new HttpError(400, 'username and code are required');
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Two queries rather than one outer join: PostgreSQL refuses FOR UPDATE on
    // the nullable side of a LEFT JOIN, and the user row has to be locked even
    // when no usable code exists.
    const { rows: userRows } = await client.query(
      'SELECT user_id, is_phone_verified FROM users WHERE username = $1 FOR UPDATE',
      [username],
    );

    const user = userRows[0];
    if (!user) throw new HttpError(404, 'No such user');
    if (user.is_phone_verified) throw new HttpError(409, 'Phone number is already verified');

    // Newest unused code that has not expired. Older rows stay as the record
    // of what was sent, but can no longer be used.
    const { rows: codeRows } = await client.query(
      `SELECT phone_verification_id, code
         FROM phone_verifications
        WHERE user_id = $1
          AND verified_at IS NULL
          AND expires_at > NOW()
        ORDER BY sent_at DESC
        LIMIT 1
        FOR UPDATE`,
      [user.user_id],
    );

    const row = codeRows[0];
    if (!row) throw new HttpError(410, 'Code has expired; request a new one');
    if (row.code !== code) throw new HttpError(401, 'Incorrect code');

    await client.query(
      'UPDATE phone_verifications SET verified_at = NOW() WHERE phone_verification_id = $1',
      [row.phone_verification_id],
    );
    await client.query('UPDATE users SET is_phone_verified = TRUE WHERE user_id = $1', [
      user.user_id,
    ]);

    await client.query('COMMIT');
    return true;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Check a password and return a signed token (US-03, US-04).
 *
 * A wrong username and a wrong password give the same 401 on purpose: a
 * different message for each would tell an attacker which usernames exist.
 *
 * The payload is { sub, role } because that is what middleware/auth.js reads.
 */
async function login({ username, password }) {
  if (typeof username !== 'string' || typeof password !== 'string') {
    throw new HttpError(400, 'username and password are required');
  }

  const user = await findByUsername(username);

  // Hash a throwaway value when the user does not exist, so that a missing
  // account does not answer measurably faster than a wrong password.
  const hash = user ? user.password_hash : await bcrypt.hash('absent', 1);
  const passwordMatches = await bcrypt.compare(password, hash);

  if (!user || !passwordMatches) {
    throw new HttpError(401, 'Incorrect username or password');
  }
  if (user.account_status === 'suspended') {
    throw new HttpError(403, 'Account is suspended');
  }

  const token = jwt.sign({ sub: user.user_id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '2h',
  });

  delete user.password_hash;
  return { token, user };
}

/** The current user, read fresh rather than trusted from the token (US-26). */
async function getById(userId) {
  const { rows } = await pool.query(
    `SELECT ${PUBLIC_USER_COLUMNS} FROM users WHERE user_id = $1`,
    [userId],
  );
  if (!rows[0]) throw new HttpError(404, 'No such user');
  return rows[0];
}

module.exports = { register, resendCode, verifyPhone, login, getById };
