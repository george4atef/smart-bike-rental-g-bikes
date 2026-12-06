/**
 * Trip figures shown to the rider after a ride and totalled in /me/stats.
 *
 * The constants below are rounded public averages, declared in one place so
 * the whole API reports the same numbers and they can be corrected once.
 */

// Average tailpipe CO2 of a small petrol car, grams per kilometre. The rider
// "saves" this by cycling the same distance instead of driving it.
const CAR_CO2_GRAMS_PER_KM = 120;

// Energy an average adult burns cycling at a moderate pace, kcal per km.
const CALORIES_PER_KM = 30;

// Used only when the client sends no distance: a moderate city-cycling speed.
const AVERAGE_SPEED_KMH = 15;

/**
 * Work out the distance of a trip.
 * The rider app normally sends the distance it tracked by GPS. If it does
 * not, the distance is estimated from how long the bike was out.
 *
 * @param {number|null|undefined} reportedKm distance sent by the client
 * @param {number} minutes duration of the rental in minutes
 * @returns {number} distance in kilometres, rounded to 2 decimals
 */
function resolveDistanceKm(reportedKm, minutes) {
  const km =
    reportedKm === null || reportedKm === undefined || Number.isNaN(Number(reportedKm))
      ? (minutes / 60) * AVERAGE_SPEED_KMH
      : Number(reportedKm);
  return Math.round(km * 100) / 100;
}

/**
 * CO2 the rider avoided by not driving, in grams.
 * @param {number} distanceKm
 * @returns {number}
 */
function co2SavedGrams(distanceKm) {
  return Math.round(distanceKm * CAR_CO2_GRAMS_PER_KM * 100) / 100;
}

/**
 * Energy the rider burned, in kcal.
 * @param {number} distanceKm
 * @returns {number}
 */
function caloriesBurned(distanceKm) {
  return Math.round(distanceKm * CALORIES_PER_KM * 100) / 100;
}

module.exports = {
  CAR_CO2_GRAMS_PER_KM,
  CALORIES_PER_KM,
  AVERAGE_SPEED_KMH,
  resolveDistanceKm,
  co2SavedGrams,
  caloriesBurned,
};
