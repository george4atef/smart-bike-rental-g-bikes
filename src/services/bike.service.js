/**
 * Bikes: the fleet, the QR codes that unlock them, the smart lock and the
 * live GPS position.
 *
 * unlockAndStartTrip is the heart of the API and the one place that needs a
 * real transaction.
 */
const crypto = require('crypto');
const QRCode = require('qrcode');

const pool = require('../config/db');
const HttpError = require('../utils/httpError');
const { expireStale } = require('./reservation.service');

const BIKE_STATUSES = ['AVAILABLE', 'RESERVED', 'RENTED', 'MAINTENANCE'];
const BIKE_TYPES = ['CITY', 'ELECTRIC', 'CARGO'];

// An admin may move a bike between these by hand. RENTED is left out on
// purpose: a bike becomes rented by being unlocked, never by an edit.
const ADMIN_SETTABLE_STATUSES = ['AVAILABLE', 'MAINTENANCE'];

/**
 * The fleet, newest first, optionally filtered.
 * US-25 for admins, and the rider's "which bikes are near me" list.
 *
 * Filters are appended as numbered placeholders, never as string
 * concatenation, so a crafted query string cannot change the SQL.
 */
async function list({ status, station_id, type, available } = {}) {
  const conditions = [];
  const values = [];

  if (status) {
    if (!BIKE_STATUSES.includes(status)) {
      throw new HttpError(400, `status must be one of ${BIKE_STATUSES.join(', ')}`);
    }
    values.push(status);
    conditions.push(`b.status = $${values.length}`);
  }
  if (station_id) {
    values.push(station_id);
    conditions.push(`b.station_id = $${values.length}`);
  }
  if (type) {
    if (!BIKE_TYPES.includes(type)) {
      throw new HttpError(400, `type must be one of ${BIKE_TYPES.join(', ')}`);
    }
    values.push(type);
    conditions.push(`b.type = $${values.length}`);
  }
  // ?available=true is the common case and needs no knowledge of the enum.
  if (available === 'true') conditions.push(`b.status = 'AVAILABLE'`);

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  await expireStale();

  const { rows } = await pool.query(
    `SELECT b.bike_id, b.model, b.type, b.status, b.lock_state,
            b.station_id, s.name AS station_name,
            b.lat::float, b.lng::float, b.location_updated_at
     FROM bikes b
     LEFT JOIN stations s ON s.station_id = b.station_id
     ${where}
     ORDER BY b.bike_id`,
    values,
  );
  return rows;
}

/**
 * One bike with its active QR payload, or 404.
 */
async function getById(bikeId) {
  const { rows } = await pool.query(
    `SELECT b.bike_id, b.model, b.type, b.status, b.lock_state,
            b.station_id, s.name AS station_name,
            b.lat::float, b.lng::float, b.location_updated_at,
            q.payload AS qr_payload
     FROM bikes b
     LEFT JOIN stations s ON s.station_id = b.station_id
     LEFT JOIN qr_codes q ON q.bike_id = b.bike_id AND q.is_active
     WHERE b.bike_id = $1`,
    [bikeId],
  );
  if (!rows[0]) throw new HttpError(404, 'Bike not found');
  return rows[0];
}

/**
 * Add a bike to the fleet and print its QR code. Admin only.
 * US-08 and US-25: every bike carries a unique QR code.
 *
 * The payload is random rather than sequential, so a rider cannot guess
 * another bike's code and unlock it without scanning. The data URL is the
 * PNG the admin screen shows for printing.
 *
 * @throws {HttpError} 400 on bad input, 404 if the station does not exist
 */
async function create({ model, type = 'CITY', station_id }) {
  if (!model) throw new HttpError(400, 'model is required');
  if (!BIKE_TYPES.includes(type)) {
    throw new HttpError(400, `type must be one of ${BIKE_TYPES.join(', ')}`);
  }
  if (!station_id) throw new HttpError(400, 'station_id is required');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const station = await client.query('SELECT 1 FROM stations WHERE station_id = $1', [
      station_id,
    ]);
    if (!station.rowCount) throw new HttpError(404, 'Station not found');

    // Unguessable payload, unique by construction.
    const payload = `GIU-BIKE-${crypto.randomBytes(8).toString('hex').toUpperCase()}`;

    const { rows } = await client.query(
      `INSERT INTO bikes (qr_code, model, type, status, lock_state, station_id)
       VALUES ($1, $2, $3, 'AVAILABLE', 'LOCKED', $4)
       RETURNING bike_id, model, type, status, lock_state, station_id`,
      [payload, model, type, station_id],
    );
    const bike = rows[0];

    // Park it in the first free dock of the station, if one is free.
    await client.query(
      `UPDATE bikes SET dock_id = (
           SELECT d.dock_id FROM docks d
           LEFT JOIN bikes ob ON ob.dock_id = d.dock_id
           WHERE d.station_id = $2 AND ob.bike_id IS NULL
           ORDER BY d.dock_number LIMIT 1)
       WHERE bike_id = $1`,
      [bike.bike_id, station_id],
    );

    const qrDataUrl = await QRCode.toDataURL(payload);
    await client.query(
      `INSERT INTO qr_codes (bike_id, payload, qr_data_url) VALUES ($1, $2, $3)`,
      [bike.bike_id, payload, qrDataUrl],
    );

    await client.query('COMMIT');
    return { ...bike, qr: { payload, qr_data_url: qrDataUrl } };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Take a bike out of service or put it back. Admin only.
 * US-24 and US-25.
 *
 * @throws {HttpError} 400 on a bad status, 404 if unknown,
 *                     409 if the bike is out on a ride
 */
async function updateStatus(bikeId, status) {
  if (!ADMIN_SETTABLE_STATUSES.includes(status)) {
    throw new HttpError(
      400,
      `status must be one of ${ADMIN_SETTABLE_STATUSES.join(', ')}`,
    );
  }

  const current = await pool.query('SELECT status FROM bikes WHERE bike_id = $1', [bikeId]);
  if (!current.rowCount) throw new HttpError(404, 'Bike not found');
  if (current.rows[0].status === 'RENTED') {
    throw new HttpError(409, 'Bike is on an active rental');
  }

  const { rows } = await pool.query(
    `UPDATE bikes SET status = $2 WHERE bike_id = $1
     RETURNING bike_id, model, type, status, lock_state, station_id`,
    [bikeId, status],
  );
  return rows[0];
}

/**
 * Scan the QR code, open the lock and start the rental.
 * US-08: unlock a bike by scanning its unique QR code.
 *
 * Everything here happens in one transaction: either the bike becomes
 * rented AND the rental row exists, or neither does. SELECT ... FOR UPDATE
 * locks the bike row, so two riders scanning the same bike at the same
 * moment cannot both pass the AVAILABLE check.
 *
 * @throws {HttpError} 400 invalid QR, 404 unknown bike,
 *                     409 bike taken, rider already riding, or unpaid ride
 */
async function unlockAndStartTrip(bikeId, userId, qrPayload) {
  if (!qrPayload) throw new HttpError(400, 'qr_payload is required');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await expireStale(client);

    const bike = (
      await client.query('SELECT * FROM bikes WHERE bike_id = $1 FOR UPDATE', [bikeId])
    ).rows[0];
    if (!bike) throw new HttpError(404, 'Bike not found');

    const qr = await client.query(
      'SELECT 1 FROM qr_codes WHERE bike_id = $1 AND payload = $2 AND is_active',
      [bikeId, qrPayload],
    );
    if (!qr.rowCount) throw new HttpError(400, 'Invalid or expired QR code');

    // US-17: a reserved bike can only be unlocked by the rider who holds it.
    let reservationId = null;
    if (bike.status === 'RESERVED') {
      const hold = await client.query(
        `SELECT reservation_id FROM reservations
         WHERE bike_id = $1 AND user_id = $2 AND status = 'active' FOR UPDATE`,
        [bikeId, userId],
      );
      if (!hold.rowCount) throw new HttpError(409, 'Bike is RESERVED by another rider');
      reservationId = hold.rows[0].reservation_id;
    } else if (bike.status !== 'AVAILABLE') {
      throw new HttpError(409, `Bike is ${bike.status}`);
    }

    const active = await client.query(
      'SELECT 1 FROM rentals WHERE user_id = $1 AND docked_at IS NULL',
      [userId],
    );
    if (active.rowCount) throw new HttpError(409, 'You already have an active rental');

    // US-13: a rider with an unpaid ride cannot start another one.
    const unpaid = await client.query(
      `SELECT 1 FROM rentals WHERE user_id = $1 AND payment_status = 'unpaid'`,
      [userId],
    );
    if (unpaid.rowCount) {
      throw new HttpError(409, 'You have an unpaid ride. Settle it before renting again.');
    }

    // The price in force now, so a later price change cannot alter this bill.
    const pricing = await client.query(
      'SELECT pricing_rule_id FROM pricing_rules ORDER BY effective_from DESC LIMIT 1',
    );
    const pricingRuleId = pricing.rows[0] ? pricing.rows[0].pricing_rule_id : null;

    const startStationId = bike.station_id;

    await client.query(
      `UPDATE bikes
       SET status = 'RENTED', lock_state = 'UNLOCKED', station_id = NULL, dock_id = NULL
       WHERE bike_id = $1`,
      [bikeId],
    );

    const rental = await client.query(
      `INSERT INTO rentals (user_id, bike_id, pricing_rule_id, start_station_id, unlocked_at, reservation_id)
       VALUES ($1, $2, $3, $4, NOW(), $5)
       RETURNING rental_id, user_id, bike_id, start_station_id, unlocked_at, payment_status`,
      [userId, bikeId, pricingRuleId, startStationId, reservationId],
    );
    if (reservationId) {
      await client.query(`UPDATE reservations SET status = 'used' WHERE reservation_id = $1`, [
        reservationId,
      ]);
    }

    await client.query('COMMIT');

    // The lock device reads this command on its next lock-status poll.
    return { rental: rental.rows[0], lock: { command: 'UNLOCK' } };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * What the lock device polls for. Device key only.
 * Answers in the two words the firmware understands.
 */
async function getLockStatus(bikeId) {
  const { rows } = await pool.query(
    'SELECT bike_id, lock_state FROM bikes WHERE bike_id = $1',
    [bikeId],
  );
  if (!rows[0]) throw new HttpError(404, 'Bike not found');

  return {
    bike_id: rows[0].bike_id,
    lock_state: rows[0].lock_state,
    command: rows[0].lock_state === 'UNLOCKED' ? 'unlock' : 'lock',
  };
}

/**
 * The bike's GPS unit reports where it is. Device key only.
 * US-09: the rider sees the bike's live location.
 *
 * @throws {HttpError} 400 on a missing or out-of-range coordinate,
 *                     404 if the bike is unknown
 */
async function updateLocation(bikeId, { lat, lng }) {
  if (lat === undefined || lng === undefined) {
    throw new HttpError(400, 'lat and lng are required');
  }

  const latitude = Number(lat);
  const longitude = Number(lng);
  if (Number.isNaN(latitude) || Number.isNaN(longitude)) {
    throw new HttpError(400, 'lat and lng must be numbers');
  }
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    throw new HttpError(400, 'Out of range');
  }

  // ::float makes PostgreSQL return numbers rather than strings.
  const { rows } = await pool.query(
    `UPDATE bikes SET lat = $2, lng = $3, location_updated_at = NOW()
     WHERE bike_id = $1
     RETURNING bike_id, lat::float, lng::float, location_updated_at`,
    [bikeId, latitude, longitude],
  );
  if (!rows[0]) throw new HttpError(404, 'Bike not found');
  return rows[0];
}

/**
 * Where the bike was last seen. Any signed-in user.
 */
async function getLocation(bikeId) {
  const { rows } = await pool.query(
    `SELECT bike_id, lat::float, lng::float, location_updated_at
     FROM bikes WHERE bike_id = $1`,
    [bikeId],
  );
  if (!rows[0]) throw new HttpError(404, 'Bike not found');
  if (rows[0].lat === null || rows[0].lng === null) {
    throw new HttpError(404, 'No location reported for this bike yet');
  }
  return rows[0];
}

module.exports = {
  list,
  getById,
  create,
  updateStatus,
  unlockAndStartTrip,
  getLockStatus,
  updateLocation,
  getLocation,
  BIKE_STATUSES,
  BIKE_TYPES,
};
