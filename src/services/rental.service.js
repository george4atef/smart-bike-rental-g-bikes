/**
 * Rentals: ending a ride and reading past ones.
 *
 * A rental starts in bike.service.unlockAndStartTrip. This file is the
 * mirror image: dock the bike, lock it, work out the trip figures, and
 * settle the fare against the rider's wallet.
 */
const pool = require('../config/db');
const HttpError = require('../utils/httpError');
const { bestDiscountPercent } = require('./membership.service');
const {
  resolveDistanceKm,
  co2SavedGrams,
  caloriesBurned,
} = require('../utils/sustainability');

/**
 * End a rental by docking the bike.
 * US-14: the rider ends the rental by docking the bike.
 * US-11: the fare is minutes x price per minute, charged after the ride.
 *
 * One transaction covers the whole settlement, so a ride can never be
 * closed without its bike being released, or charged twice.
 *
 * @param {number} rentalId
 * @param {number} userId   from the token, so one rider cannot end another's ride
 * @param {{end_station_id:number, distance_km?:number}} body
 * @throws {HttpError} 400 bad input, 403 not your rental, 404 unknown,
 *                     409 already ended or the station is full
 */
async function endRental(rentalId, userId, { end_station_id, distance_km }) {
  if (!end_station_id) throw new HttpError(400, 'end_station_id is required');
  if (distance_km !== undefined && Number(distance_km) < 0) {
    throw new HttpError(400, 'distance_km cannot be negative');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const rental = (
      await client.query('SELECT * FROM rentals WHERE rental_id = $1 FOR UPDATE', [
        rentalId,
      ])
    ).rows[0];
    if (!rental) throw new HttpError(404, 'Rental not found');
    if (rental.user_id !== userId) throw new HttpError(403, 'This is not your rental');
    if (rental.docked_at) throw new HttpError(409, 'Rental has already ended');

    // US-15: a full station cannot take the bike, so the rider is told to
    // use the nearest station that still has a free dock.
    const station = (
      await client.query(
        `SELECT s.station_id, s.name, s.capacity,
                COUNT(b.bike_id)::int AS parked
         FROM stations s
         LEFT JOIN bikes b ON b.station_id = s.station_id
         WHERE s.station_id = $1
         GROUP BY s.station_id`,
        [end_station_id],
      )
    ).rows[0];
    if (!station) throw new HttpError(404, 'End station not found');

    if (station.parked >= station.capacity) {
      const nearest = await findNearestFreeStation(client, end_station_id);
      throw new HttpError(
        409,
        nearest
          ? `Station is full. Nearest station with a free dock: ${nearest.name} (id ${nearest.station_id})`
          : 'Station is full and no other station has a free dock',
      );
    }

    // Trip figures. The duration comes from the database clock at both
    // ends, so a wrong clock on the rider's phone cannot change the bill.
    const dockedAt = new Date();
    const minutes = (dockedAt - new Date(rental.unlocked_at)) / 60000;
    const km = resolveDistanceKm(distance_km, minutes);
    const co2 = co2SavedGrams(km);
    const kcal = caloriesBurned(km);

    // US-11: the price that was in force when the ride started.
    const pricing = rental.pricing_rule_id
      ? (
          await client.query(
            'SELECT price_per_minute FROM pricing_rules WHERE pricing_rule_id = $1',
            [rental.pricing_rule_id],
          )
        ).rows[0]
      : null;
    const pricePerMinute = pricing ? Number(pricing.price_per_minute) : 0;
    // US-20: the best promotion open to the rider's level takes its
    // percentage off the fare.
    const discountPercent = await bestDiscountPercent(client, userId);
    const fullFare = Math.ceil(minutes) * pricePerMinute;
    const cost = Math.round(fullFare * (1 - discountPercent / 100) * 100) / 100;

    // US-12: pay from the wallet if it covers the fare, otherwise the ride
    // is left unpaid and US-13 blocks the next one until it is settled.
    const wallet = (
      await client.query('SELECT * FROM wallets WHERE user_id = $1 FOR UPDATE', [userId])
    ).rows[0];

    let paymentStatus = 'paid';
    if (!wallet || Number(wallet.balance) < cost) {
      paymentStatus = 'unpaid';
    } else if (cost > 0) {
      await client.query(
        'UPDATE wallets SET balance = balance - $2, updated_at = NOW() WHERE wallet_id = $1',
        [wallet.wallet_id, cost],
      );
      await client.query(
        `INSERT INTO wallet_transactions (wallet_id, transaction_type, amount, rental_id)
         VALUES ($1, 'rental_charge', $2, $3)`,
        [wallet.wallet_id, cost, rentalId],
      );
    }

    const updated = await client.query(
      `UPDATE rentals
       SET docked_at = $2, end_station_id = $3, distance_km = $4,
           co2_saved_g = $5, calories_burned = $6, total_cost = $7,
           payment_status = $8
       WHERE rental_id = $1
       RETURNING rental_id, bike_id, start_station_id, end_station_id,
                 unlocked_at, docked_at, distance_km::float, co2_saved_g::float,
                 calories_burned::float, total_cost::float, payment_status`,
      [rentalId, dockedAt, end_station_id, km, co2, kcal, cost, paymentStatus],
    );

    // Put the bike back: parked, locked, and in a free dock if there is one.
    await client.query(
      `UPDATE bikes
       SET status = 'AVAILABLE', lock_state = 'LOCKED', station_id = $2,
           dock_id = (SELECT d.dock_id FROM docks d
                      LEFT JOIN bikes ob ON ob.dock_id = d.dock_id
                      WHERE d.station_id = $2 AND ob.bike_id IS NULL
                      ORDER BY d.dock_number LIMIT 1)
       WHERE bike_id = $1`,
      [rental.bike_id, end_station_id],
    );

    await client.query('COMMIT');

    return {
      rental: updated.rows[0],
      duration_minutes: Math.round(minutes),
      discount_percent: discountPercent,
      lock: { command: 'LOCK' },
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * The closest station to a given one that still has a free dock.
 * Distance is compared with the squared difference in degrees, which is
 * enough to rank stations within one city and needs no extra extension.
 *
 * @returns {Promise<{station_id:number,name:string}|null>}
 */
async function findNearestFreeStation(client, fromStationId) {
  const { rows } = await client.query(
    // CROSS JOIN, not a comma: an explicit JOIN binds tighter than a comma
    // join, so with "FROM stations s, origin o LEFT JOIN bikes b ON ... s ..."
    // the alias s is not yet visible inside the ON clause.
    `WITH origin AS (SELECT latitude, longitude FROM stations WHERE station_id = $1)
     SELECT s.station_id, s.name
     FROM stations s
     LEFT JOIN bikes b ON b.station_id = s.station_id
     CROSS JOIN origin o
     WHERE s.station_id <> $1 AND s.is_active
     GROUP BY s.station_id, o.latitude, o.longitude
     HAVING COUNT(b.bike_id) < s.capacity
     ORDER BY POWER(s.latitude - o.latitude, 2) + POWER(s.longitude - o.longitude, 2)
     LIMIT 1`,
    [fromStationId],
  );
  return rows[0] || null;
}

/**
 * The rider's own past and current rides, newest first.
 * US-22: see each ride's times, duration and cost.
 */
async function history(userId) {
  const { rows } = await pool.query(
    `SELECT r.rental_id, r.bike_id,
            r.start_station_id, ss.name AS start_station_name,
            r.end_station_id,   es.name AS end_station_name,
            r.unlocked_at, r.docked_at,
            ROUND(EXTRACT(EPOCH FROM (r.docked_at - r.unlocked_at)) / 60)::int
                                        AS duration_minutes,
            r.distance_km::float, r.co2_saved_g::float, r.calories_burned::float,
            r.total_cost::float, r.payment_status
     FROM rentals r
     LEFT JOIN stations ss ON ss.station_id = r.start_station_id
     LEFT JOIN stations es ON es.station_id = r.end_station_id
     WHERE r.user_id = $1
     ORDER BY r.unlocked_at DESC`,
    [userId],
  );
  return rows;
}

/**
 * The rider's ride in progress, or null.
 */
async function active(userId) {
  const { rows } = await pool.query(
    `SELECT rental_id, bike_id, start_station_id, unlocked_at
     FROM rentals WHERE user_id = $1 AND docked_at IS NULL`,
    [userId],
  );
  return rows[0] || null;
}

module.exports = { endRental, history, active };
