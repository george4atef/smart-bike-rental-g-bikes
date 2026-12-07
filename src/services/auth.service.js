/**
 * Registration and login.
 *
 * Business rules and SQL only: this file never sees req or res.
 */
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const pool = require('../config/db');
const HttpError = require('../utils/httpError');

// Work factor for bcrypt. Higher is slower to crack and slower to log in;
// 10 is the usual balance for an application of this size.
const SALT_ROUNDS = 10;

// Columns safe to return to a client: never password_hash.
const PUBLIC_USER_COLUMNS = 'user_id, full_name, email, phone_number, role, created_at';

/**
 * Sign a JWT carrying the user's id and role.
 * The middleware reads exactly these two claims back out.
 */
function signToken(user) {
  return jwt.sign({ sub: user.user_id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '2h',
  });
}

/**
 * Create a rider account and its wallet.
 * US-01: register with a unique account and a securely stored password.
 *
 * @throws {HttpError} 400 on missing fields, 409 if the email is taken
 */
async function register({ full_name, email, password, phone_number }) {
  if (!full_name || !email || !password) {
    throw new HttpError(400, 'full_name, email and password are required');
  }
  if (String(password).length < 8) {
    throw new HttpError(400, 'Password must be at least 8 characters');
  }

  const normalisedEmail = String(email).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalisedEmail)) {
    throw new HttpError(400, 'Invalid email address');
  }

  // US-04: only the hash is ever stored.
  const passwordHash = await bcrypt.hash(String(password), SALT_ROUNDS);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const existing = await client.query('SELECT 1 FROM users WHERE email = $1', [
      normalisedEmail,
    ]);
    if (existing.rowCount) {
      throw new HttpError(409, 'An account with that email already exists');
    }

    // phone_number is UNIQUE too, so say which field clashed rather than
    // letting the database raise a generic duplicate-key error.
    if (phone_number) {
      const phoneTaken = await client.query(
        'SELECT 1 FROM users WHERE phone_number = $1',
        [phone_number],
      );
      if (phoneTaken.rowCount) {
        throw new HttpError(409, 'An account with that phone number already exists');
      }
    }

    const { rows } = await client.query(
      `INSERT INTO users (full_name, email, password_hash, phone_number, role)
       VALUES ($1, $2, $3, $4, 'rider')
       RETURNING ${PUBLIC_USER_COLUMNS}`,
      [full_name, normalisedEmail, passwordHash, phone_number || null],
    );
    const user = rows[0];

    // Every rider needs a wallet before their first ride can be charged.
    await client.query('INSERT INTO wallets (user_id, balance) VALUES ($1, 0)', [
      user.user_id,
    ]);

    await client.query('COMMIT');
    return { user, token: signToken(user) };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Check an email and password and return a token.
 * US-03: log in to access the account.
 *
 * The same 401 message is returned whether the email is unknown or the
 * password is wrong, so the response cannot be used to discover which
 * email addresses are registered.
 *
 * @throws {HttpError} 400 on missing fields, 401 on bad credentials,
 *                     403 if the account is suspended
 */
async function login({ email, password }) {
  if (!email || !password) {
    throw new HttpError(400, 'email and password are required');
  }

  const { rows } = await pool.query(
    `SELECT user_id, full_name, email, phone_number, role, account_status,
            password_hash, created_at
     FROM users WHERE email = $1`,
    [String(email).trim().toLowerCase()],
  );
  const user = rows[0];

  // bcrypt.compare is still run against a dummy hash when the user does not
  // exist, so both paths take about the same time.
  const hash = user ? user.password_hash : '$2b$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinv';
  const passwordMatches = await bcrypt.compare(String(password), hash);

  if (!user || !passwordMatches) {
    throw new HttpError(401, 'Invalid email or password');
  }
  if (user.account_status !== 'active') {
    throw new HttpError(403, 'Account is suspended');
  }

  delete user.password_hash;
  delete user.account_status;
  return { user, token: signToken(user) };
}

module.exports = { register, login, signToken, PUBLIC_USER_COLUMNS };
