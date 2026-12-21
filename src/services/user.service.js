/**
 * The signed-in rider's own profile and ride statistics.
 */
const bcrypt = require('bcrypt');
const pool = require('../config/db');
const HttpError = require('../utils/httpError');
const { PUBLIC_USER_COLUMNS } = require('./auth.service');

/**
 * The profile of the signed-in user.
 * @throws {HttpError} 404 if the account has since been deleted
 */
async function getProfile(userId) {
  const { rows } = await pool.query(
    `SELECT ${PUBLIC_USER_COLUMNS} FROM users WHERE user_id = $1`,
    [userId],
  );
  if (!rows[0]) throw new HttpError(404, 'User not found');
  return rows[0];
}

/**
 * Update the name and phone number of the signed-in user.
 * Only these two fields can be changed here: role, email and password are
 * deliberately not updatable through this endpoint.
 *
 * @throws {HttpError} 400 if neither field was supplied
 */
async function updateProfile(userId, { full_name, phone_number }) {
  if (full_name === undefined && phone_number === undefined) {
    throw new HttpError(400, 'Provide full_name and/or phone_number');
  }
  if (full_name !== undefined && !String(full_name).trim()) {
    throw new HttpError(400, 'full_name cannot be empty');
  }

  // phone_number is UNIQUE, so say which field clashed rather than letting
  // the database raise a generic duplicate-key error.
  if (phone_number !== undefined && phone_number !== null) {
    const taken = await pool.query(
      'SELECT 1 FROM users WHERE phone_number = $1 AND user_id <> $2',
      [phone_number, userId],
    );
    if (taken.rowCount) {
      throw new HttpError(409, 'That phone number belongs to another account');
    }
  }

  // COALESCE leaves a column untouched when its parameter is null, so one
  // statement handles "name only", "phone only" and "both".
  const { rows } = await pool.query(
    `UPDATE users
     SET full_name    = COALESCE($2, full_name),
         phone_number = COALESCE($3, phone_number)
     WHERE user_id = $1
     RETURNING ${PUBLIC_USER_COLUMNS}`,
    [userId, full_name ?? null, phone_number ?? null],
  );
  if (!rows[0]) throw new HttpError(404, 'User not found');
  return rows[0];
}

/**
 * Lifetime totals across the rider's finished rentals.
 * US-22: see what you have ridden and what it saved.
 *
 * Only rentals with a dock time count, so a ride in progress is not
 * totalled before its figures exist.
 */
async function getStats(userId) {
  const { rows } = await pool.query(
    `SELECT COUNT(*)::int                                      AS total_rides,
            COALESCE(SUM(distance_km), 0)::float               AS total_distance_km,
            COALESCE(SUM(co2_saved_g), 0)::float               AS total_co2_saved_g,
            COALESCE(SUM(calories_burned), 0)::float           AS total_calories_burned,
            COALESCE(SUM(EXTRACT(EPOCH FROM (docked_at - unlocked_at)) / 60), 0)::float
                                                               AS total_minutes
     FROM rentals
     WHERE user_id = $1 AND docked_at IS NOT NULL`,
    [userId],
  );

  const stats = rows[0];
  return {
    ...stats,
    total_minutes: Math.round(stats.total_minutes),
    // The same saving expressed in kilograms, which reads better in the app.
    total_co2_saved_kg: Math.round((stats.total_co2_saved_g / 1000) * 100) / 100,
  };
}

/**
 * Change the signed-in user's password.
 * The current password must be right, so a stolen token alone cannot lock the
 * owner out. Only a new bcrypt hash is stored (US-04).
 *
 * @throws {HttpError} 400 on a missing or weak password, 401 if the current one is wrong
 */
async function changePassword(userId, { current_password, new_password }) {
  if (!current_password || !new_password) {
    throw new HttpError(400, 'current_password and new_password are required');
  }
  if (String(new_password).length < 8) {
    throw new HttpError(400, 'New password must be at least 8 characters');
  }
  if (current_password === new_password) {
    throw new HttpError(400, 'New password must be different from the current one');
  }
  const { rows } = await pool.query('SELECT password_hash FROM users WHERE user_id = $1', [userId]);
  if (!rows[0]) throw new HttpError(404, 'User not found');
  const matches = await bcrypt.compare(String(current_password), rows[0].password_hash);
  if (!matches) throw new HttpError(401, 'Current password is wrong');
  const hash = await bcrypt.hash(String(new_password), 10);
  await pool.query('UPDATE users SET password_hash = $2 WHERE user_id = $1', [userId, hash]);
  return { message: 'Password changed' };
}

module.exports = { getProfile, updateProfile, getStats, changePassword };
