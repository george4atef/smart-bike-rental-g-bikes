/**
 * Membership level and promotions (US-19, US-20).
 *
 * The level is never stored on the rider: it is the highest level whose
 * min_rides the rider has reached, counted from finished rides. Storing it
 * would mean a second place to keep in step with the ride history.
 */
const pool = require('../config/db');

/** Finished rides of a rider. `q` is a pool or a transaction client. */
async function completedRides(q, userId) {
  const { rows } = await q.query(
    'SELECT COUNT(*)::int AS n FROM rentals WHERE user_id = $1 AND docked_at IS NOT NULL',
    [userId],
  );
  return rows[0].n;
}

/** Promotions that are switched on, in date, and open to the given level. */
async function activePromotions(q, levelId) {
  if (!levelId) return [];
  const { rows } = await q.query(
    `SELECT p.promotion_id, p.title, p.description,
            p.discount_percent::float AS discount_percent, p.valid_to::text AS valid_to
     FROM promotions p
     JOIN promotion_levels pl ON pl.promotion_id = p.promotion_id
     WHERE pl.membership_level_id = $1
       AND p.is_active
       AND CURRENT_DATE BETWEEN p.valid_from AND p.valid_to
     ORDER BY p.discount_percent DESC`,
    [levelId],
  );
  return rows;
}

/** The rider's level, progress to the next one, and the promotions open to them. */
async function summary(userId, q = pool) {
  const rides = await completedRides(q, userId);
  const levels = (
    await q.query('SELECT membership_level_id, name, min_rides FROM membership_levels ORDER BY min_rides')
  ).rows;
  const current = [...levels].reverse().find((l) => l.min_rides <= rides) || null;
  const next = levels.find((l) => l.min_rides > rides) || null;
  const promotions = await activePromotions(q, current && current.membership_level_id);
  return {
    completed_rides: rides,
    level: current && current.name,
    next_level: next ? { name: next.name, rides_to_go: next.min_rides - rides } : null,
    promotions,
    best_discount_percent: promotions.length ? promotions[0].discount_percent : 0,
  };
}

/** The biggest discount that applies to this rider today (0 if none). */
async function bestDiscountPercent(q, userId) {
  return (await summary(userId, q)).best_discount_percent;
}

module.exports = { summary, bestDiscountPercent };
