/**
 * Dock stations and how full they are.
 */
const pool = require('../config/db');
const HttpError = require('../utils/httpError');

/**
 * Every active station with its live occupancy.
 * US-07: see stations on a map with name, available bikes and capacity.
 *
 * LEFT JOIN keeps a station that currently holds no bikes; the FILTER
 * clause counts only the bikes that can actually be rented, so a bike under
 * maintenance does not look available.
 */
async function listWithOccupancy() {
  const { rows } = await pool.query(
    `SELECT s.station_id,
            s.name,
            s.latitude::float  AS lat,
            s.longitude::float AS lng,
            s.capacity,
            COUNT(b.bike_id) FILTER (WHERE b.status = 'AVAILABLE')::int AS available_bikes,
            GREATEST(s.capacity - COUNT(b.bike_id)::int, 0)             AS free_docks
     FROM stations s
     LEFT JOIN bikes b ON b.station_id = s.station_id
     WHERE s.is_active
     GROUP BY s.station_id
     ORDER BY s.name`,
  );
  return rows;
}

/**
 * One station, or 404.
 */
async function getById(stationId) {
  const { rows } = await pool.query(
    `SELECT station_id, name, latitude::float AS lat, longitude::float AS lng,
            capacity, is_active
     FROM stations WHERE station_id = $1`,
    [stationId],
  );
  if (!rows[0]) throw new HttpError(404, 'Station not found');
  return rows[0];
}

/**
 * Add a station to the map. Admin only.
 * US-25: keep the fleet and map accurate.
 *
 * Creating the station also creates its docks, so capacity and the number
 * of dock rows can never disagree.
 *
 * @throws {HttpError} 400 on missing or out-of-range values,
 *                     409 if the name is taken
 */
async function create({ name, lat, lng, capacity }) {
  if (!name || lat === undefined || lng === undefined || capacity === undefined) {
    throw new HttpError(400, 'name, lat, lng and capacity are required');
  }

  const latitude = Number(lat);
  const longitude = Number(lng);
  const docks = Number.parseInt(capacity, 10);

  if (Number.isNaN(latitude) || latitude < -90 || latitude > 90) {
    throw new HttpError(400, 'lat must be between -90 and 90');
  }
  if (Number.isNaN(longitude) || longitude < -180 || longitude > 180) {
    throw new HttpError(400, 'lng must be between -180 and 180');
  }
  if (Number.isNaN(docks) || docks < 1) {
    throw new HttpError(400, 'capacity must be a positive whole number');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const duplicate = await client.query('SELECT 1 FROM stations WHERE name = $1', [name]);
    if (duplicate.rowCount) {
      throw new HttpError(409, 'A station with that name already exists');
    }

    const { rows } = await client.query(
      `INSERT INTO stations (name, latitude, longitude, capacity)
       VALUES ($1, $2, $3, $4)
       RETURNING station_id, name, latitude::float AS lat, longitude::float AS lng,
                 capacity, is_active`,
      [name, latitude, longitude, docks],
    );
    const station = rows[0];

    // generate_series numbers the docks 1..capacity in one statement.
    await client.query(
      `INSERT INTO docks (station_id, dock_number)
       SELECT $1, n FROM generate_series(1, $2) AS n`,
      [station.station_id, docks],
    );

    await client.query('COMMIT');
    return station;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { listWithOccupancy, getById, create };
