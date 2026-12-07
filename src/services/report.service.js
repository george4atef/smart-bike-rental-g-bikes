/**
 * Damage reports and the admin's fleet statistics.
 */
const pool = require('../config/db');
const HttpError = require('../utils/httpError');

/**
 * A rider reports a damaged or faulty bike.
 * US-21: unsafe bikes are taken out of service straight away.
 *
 * Filing the report and flagging the bike happen together, so a reported
 * bike can never stay rentable because the second statement failed.
 *
 * @throws {HttpError} 400 on a missing description, 404 if the bike is unknown
 */
async function create(userId, { bike_id, description, photo_url }) {
  if (!bike_id) throw new HttpError(400, 'bike_id is required');
  if (!description || !String(description).trim()) {
    throw new HttpError(400, 'description is required');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const bike = (
      await client.query('SELECT status FROM bikes WHERE bike_id = $1 FOR UPDATE', [
        bike_id,
      ])
    ).rows[0];
    if (!bike) throw new HttpError(404, 'Bike not found');

    const { rows } = await client.query(
      `INSERT INTO damage_reports (bike_id, reported_by_user_id, description, photo_url)
       VALUES ($1, $2, $3, $4)
       RETURNING damage_report_id, bike_id, description, photo_url, status, created_at`,
      [bike_id, userId, String(description).trim(), photo_url || null],
    );

    // A bike out on a ride keeps its RENTED status until it is docked; the
    // admin takes it out of service when the report is reviewed.
    if (bike.status !== 'RENTED') {
      await client.query(
        `UPDATE bikes SET status = 'MAINTENANCE' WHERE bike_id = $1`,
        [bike_id],
      );
    }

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
 * All reports, newest first. Admin only.
 * US-24: review damage reports.
 *
 * @param {{status?:string}} filter optional OPEN / RESOLVED
 */
async function list({ status } = {}) {
  const values = [];
  let where = '';

  if (status) {
    if (!['OPEN', 'RESOLVED'].includes(status)) {
      throw new HttpError(400, 'status must be OPEN or RESOLVED');
    }
    values.push(status);
    where = `WHERE dr.status = $1`;
  }

  const { rows } = await pool.query(
    `SELECT dr.damage_report_id, dr.bike_id, b.model AS bike_model,
            dr.reported_by_user_id, u.full_name AS reported_by,
            dr.description, dr.photo_url, dr.status,
            dr.reviewed_by_user_id, dr.reviewed_at, dr.created_at
     FROM damage_reports dr
     JOIN users u ON u.user_id = dr.reported_by_user_id
     LEFT JOIN bikes b ON b.bike_id = dr.bike_id
     ${where}
     ORDER BY dr.created_at DESC`,
    values,
  );
  return rows;
}

/**
 * Close a report and decide what happens to the bike. Admin only.
 * US-24: clear the bike or keep it out of service.
 *
 * @param {boolean} returnToService true puts the bike back in the fleet
 * @throws {HttpError} 404 unknown report, 409 already resolved
 */
async function resolve(reportId, adminId, returnToService) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const report = (
      await client.query(
        'SELECT * FROM damage_reports WHERE damage_report_id = $1 FOR UPDATE',
        [reportId],
      )
    ).rows[0];
    if (!report) throw new HttpError(404, 'Report not found');
    if (report.status === 'RESOLVED') throw new HttpError(409, 'Report is already resolved');

    const { rows } = await client.query(
      `UPDATE damage_reports
       SET status = 'RESOLVED', reviewed_by_user_id = $2, reviewed_at = NOW()
       WHERE damage_report_id = $1
       RETURNING damage_report_id, bike_id, status, reviewed_by_user_id, reviewed_at`,
      [reportId, adminId],
    );

    if (returnToService) {
      // Only a bike that is still parked can be released; one that is out
      // on a ride is dealt with when it docks.
      await client.query(
        `UPDATE bikes SET status = 'AVAILABLE'
         WHERE bike_id = $1 AND status = 'MAINTENANCE'`,
        [report.bike_id],
      );
    }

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
 * Fleet statistics for the admin dashboard.
 * Each figure is its own small query, which keeps every number obvious and
 * lets a reader check them one at a time in pgAdmin.
 */
async function fleetStats() {
  const [bikes, stations, rentals, reports, riders] = await Promise.all([
    pool.query(
      `SELECT COUNT(*)::int                                           AS total,
              COUNT(*) FILTER (WHERE status = 'AVAILABLE')::int       AS available,
              COUNT(*) FILTER (WHERE status = 'RENTED')::int          AS rented,
              COUNT(*) FILTER (WHERE status = 'MAINTENANCE')::int     AS maintenance
       FROM bikes`,
    ),
    pool.query(
      `SELECT COUNT(*)::int AS total, COALESCE(SUM(capacity), 0)::int AS total_docks
       FROM stations WHERE is_active`,
    ),
    pool.query(
      `SELECT COUNT(*)::int                                          AS total,
              COUNT(*) FILTER (WHERE docked_at IS NULL)::int         AS active,
              COUNT(*) FILTER (WHERE payment_status = 'unpaid')::int AS unpaid,
              COALESCE(SUM(total_cost), 0)::float                    AS revenue,
              COALESCE(SUM(distance_km), 0)::float                   AS total_distance_km,
              COALESCE(SUM(co2_saved_g), 0)::float                   AS total_co2_saved_g
       FROM rentals`,
    ),
    pool.query(
      `SELECT COUNT(*) FILTER (WHERE status = 'OPEN')::int     AS open,
              COUNT(*) FILTER (WHERE status = 'RESOLVED')::int AS resolved
       FROM damage_reports`,
    ),
    pool.query(`SELECT COUNT(*)::int AS total FROM users WHERE role = 'rider'`),
  ]);

  return {
    bikes: bikes.rows[0],
    stations: stations.rows[0],
    rentals: rentals.rows[0],
    reports: reports.rows[0],
    riders: riders.rows[0],
  };
}

module.exports = { create, list, resolve, fleetStats };
