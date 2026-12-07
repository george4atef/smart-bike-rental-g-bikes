/**
 * Everything the /api/auth endpoints do to the database.
 *
 * The router stays thin: it reads the request, calls one function here, and
 * sends back whatever is returned. All SQL and all rules live in this file,
 * which is what lets the same logic be reused (and tested) without Express.
 *
 * Errors are thrown as HttpError, never written to `res`. middleware/
 * errorHandler.js turns them into JSON, and it already maps PostgreSQL's
 * unique-violation code (23505) to a 409, so a duplicate email does not need
 * to be checked with a SELECT first.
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
  user_id, full_name, email, username, phone_number, role,
  is_phone_verified, account_status, membership_level_id, created_at
`;

/**
 * Reject input the database would reject anyway, but with a clear message.
 *
 * Milestone 3 registers by email: 04_milestone3_migration.sql makes email and
 * full_name NOT NULL and makes username and phone_number optional, which the
 * rider sets later through the users module.
 */
function assertRegistration({ full_name, email, password }) {
  if (typeof full_name !== 'string' || full_name.trim().length < 2) {
    throw new HttpError(400, 'full_name is required');
  }
  if (full_name.length > 100) {
    throw new HttpError(400, 'full_name must be at most 100 characters');
  }
  // Deliberately loose: one @, something either side, no whitespace. Anything
  // stricter rejects addresses that are in fact valid.
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new HttpError(400, 'email must be a valid email address');
  }
  if (email.length > 255) {
    throw new HttpError(400, 'email must be at most 255 characters');
  }
  if (typeof password !== 'string' || password.length < 8) {
    throw new HttpError(400, 'password must be at least 8 characters');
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
 * Create a rider account and its wallet (US-01).
 *
 * Both in one transaction: every rider in the seed data owns a wallet,
 * including the unverified one, so a rider without one is not a state the
 * rest of the system expects to meet.
 *
 * No phone code is sent here. Since Milestone 3 a rider registers without a
 * phone number and adds one later, so there is nothing to send a code to yet;
 * verifyPhone and resendCode handle it once a number exists.
 *
 * `role` is deliberately not taken from the request. An admin account is made
 * by an admin, not by anyone who can reach the public registration endpoint.
 */
async function register({ full_name, email, password }) {
  assertRegistration({ full_name, email, password });

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const { rows } = await client.query(
      `INSERT INTO users (full_name, email, password_hash)
       VALUES ($1, $2, $3)
       RETURNING ${PUBLIC_USER_COLUMNS}`,
      [full_name.trim(), email.trim().toLowerCase(), passwordHash],
    );
    const user = rows[0];

    await client.query('INSERT INTO wallets (user_id) VALUES ($1)', [user.user_id]);

    await client.query('COMMIT');
    return { user };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    // Always release, or the pool runs out of connections after a few errors.
    client.release();
  }
}

/** Look up a user by email, including the hash, for internal use only. */
async function findByEmail(email) {
  const { rows } = await pool.query(
    `SELECT ${PUBLIC_USER_COLUMNS}, password_hash FROM users WHERE email = $1`,
    [typeof email === 'string' ? email.trim().toLowerCase() : email],
  );
  return rows[0];
}

/**
 * Issue a verification code for the phone number on a rider's account.
 *
 * Returns null, rather than throwing, when the account does not exist, has no
 * phone number yet, or is already verified: a different answer for each would
 * tell a caller which accounts exist.
 *
 * Old rows are left in place. phone_verifications is the record of every code
 * sent, and verifyPhone only ever looks at the newest unused one.
 */
async function resendCode(email) {
  const user = await findByEmail(email);

  if (!user || !user.phone_number || user.is_phone_verified) {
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
async function verifyPhone({ email, code }) {
  if (typeof email !== 'string' || typeof code !== 'string') {
    throw new HttpError(400, 'email and code are required');
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    // Two queries rather than one outer join: PostgreSQL refuses FOR UPDATE on
    // the nullable side of a LEFT JOIN, and the user row has to be locked even
    // when no usable code exists.
    const { rows: userRows } = await client.query(
      `SELECT user_id, phone_number, is_phone_verified
         FROM users WHERE email = $1 FOR UPDATE`,
      [email.trim().toLowerCase()],
    );

    const user = userRows[0];
    if (!user) throw new HttpError(404, 'No such user');
    if (user.is_phone_verified) throw new HttpError(409, 'Phone number is already verified');
    // Since Milestone 3 a rider can exist with no phone number at all.
    if (!user.phone_number) {
      throw new HttpError(409, 'No phone number on this account; add one before verifying');
    }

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
 * A wrong email and a wrong password give the same 401 on purpose: a
 * different message for each would tell an attacker which accounts exist.
 *
 * The payload is { sub, role } because that is what middleware/auth.js reads.
 */
async function login({ email, password }) {
  if (typeof email !== 'string' || typeof password !== 'string') {
    throw new HttpError(400, 'email and password are required');
  }

  const user = await findByEmail(email);

  // Hash a throwaway value when the user does not exist, so that a missing
  // account does not answer measurably faster than a wrong password.
  const hash = user ? user.password_hash : await bcrypt.hash('absent', 1);
  const passwordMatches = await bcrypt.compare(password, hash);

  if (!user || !passwordMatches) {
    throw new HttpError(401, 'Incorrect email or password');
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
