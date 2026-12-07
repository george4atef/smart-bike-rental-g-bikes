/**
 * National ID verification (US-05, US-06).
 *
 * Each attempt is a new id_verifications row, never an update: US-06 says a
 * rider whose check fails may try again, and keeping both rows preserves the
 * record of what was submitted and why it failed. A rider counts as verified
 * when any one of their rows has status 'passed'.
 */
const pool = require('../config/db');
const HttpError = require('../utils/httpError');

// The column is CHAR(14) with CHECK (national_id_number ~ '^[0-9]{14}$').
const NATIONAL_ID = /^[0-9]{14}$/;

/**
 * Submit an ID check (US-05), or retry a failed one (US-06).
 *
 * The row is created with the default status 'pending'. Deciding it is an
 * admin or an external checking service's job, not this endpoint's.
 *
 * @throws {HttpError} 400 on bad input, 409 if the rider is already verified
 */
async function submit(userId, { national_id_number, full_name, id_photo_url }) {
  if (!NATIONAL_ID.test(String(national_id_number ?? ''))) {
    throw new HttpError(400, 'national_id_number must be exactly 14 digits');
  }
  if (!full_name || !String(full_name).trim()) {
    throw new HttpError(400, 'full_name is required');
  }
  if (!id_photo_url || !String(id_photo_url).trim()) {
    throw new HttpError(400, 'id_photo_url is required');
  }

  // Nothing to retry once a check has passed.
  const passed = await pool.query(
    `SELECT 1 FROM id_verifications WHERE user_id = $1 AND status = 'passed'`,
    [userId],
  );
  if (passed.rowCount) throw new HttpError(409, 'This account is already verified');

  const { rows } = await pool.query(
    `INSERT INTO id_verifications (user_id, national_id_number, full_name, id_photo_url)
     VALUES ($1, $2, $3, $4)
     RETURNING id_verification_id, status, submitted_at`,
    [
      userId,
      String(national_id_number),
      String(full_name).trim(),
      String(id_photo_url).trim(),
    ],
  );
  return rows[0];
}

/**
 * The rider's own attempts, newest first, with whether they are verified.
 *
 * national_id_number is deliberately not returned: it is the one field here
 * the rider already knows and nobody else should see.
 */
async function myAttempts(userId) {
  const { rows } = await pool.query(
    `SELECT id_verification_id, full_name, id_photo_url, status, failure_reason,
            submitted_at
     FROM id_verifications
     WHERE user_id = $1
     ORDER BY submitted_at DESC`,
    [userId],
  );
  return {
    is_verified: rows.some((r) => r.status === 'passed'),
    attempts: rows,
  };
}

/**
 * An admin decides an attempt (US-06: a failure says why).
 *
 * @throws {HttpError} 400 on a bad status, 404 unknown, 409 already decided
 */
async function decide(verificationId, { status, failure_reason }) {
  if (!['passed', 'failed'].includes(status)) {
    throw new HttpError(400, "status must be 'passed' or 'failed'");
  }
  if (status === 'failed' && !String(failure_reason ?? '').trim()) {
    throw new HttpError(400, 'failure_reason is required when failing a check');
  }

  const current = await pool.query(
    'SELECT status FROM id_verifications WHERE id_verification_id = $1',
    [verificationId],
  );
  if (!current.rowCount) throw new HttpError(404, 'Verification attempt not found');
  if (current.rows[0].status !== 'pending') {
    throw new HttpError(409, `This attempt is already ${current.rows[0].status}`);
  }

  const { rows } = await pool.query(
    `UPDATE id_verifications
     SET status = $2, failure_reason = $3
     WHERE id_verification_id = $1
     RETURNING id_verification_id, user_id, status, failure_reason, submitted_at`,
    [verificationId, status, status === 'failed' ? String(failure_reason).trim() : null],
  );
  return rows[0];
}

/** Every attempt still waiting on a decision. Admin only. */
async function pending() {
  const { rows } = await pool.query(
    `SELECT iv.id_verification_id, iv.user_id, u.email, iv.full_name,
            iv.id_photo_url, iv.submitted_at
     FROM id_verifications iv
     JOIN users u ON u.user_id = iv.user_id
     WHERE iv.status = 'pending'
     ORDER BY iv.submitted_at`,
  );
  return rows;
}

module.exports = { submit, myAttempts, decide, pending };
