const pool = require('../config/db');
const HttpError = require('../utils/httpError');

async function listPricingRules() {
  const { rows } = await pool.query(`
    SELECT pricing_rule_id, price_per_minute, reservation_fee,
           effective_from::text AS effective_from, set_by_user_id
    FROM pricing_rules
    ORDER BY pricing_rules.effective_from DESC
  `);
  return rows;
}

async function createPricingRule({ price_per_minute, reservation_fee, effective_from }, adminUserId) {
  if (price_per_minute === undefined) throw new HttpError(400, 'price_per_minute is required');
  if (reservation_fee === undefined) throw new HttpError(400, 'reservation_fee is required');

  const price = Number(price_per_minute);
  const fee = Number(reservation_fee);
  if (!Number.isFinite(price) || price <= 0) {
    throw new HttpError(400, 'price_per_minute must be greater than 0');
  }
  if (!Number.isFinite(fee) || fee < 0) {
    throw new HttpError(400, 'reservation_fee must be greater than or equal to 0');
  }

  const values = [price, fee, effective_from || new Date(), adminUserId];
  const { rows } = await pool.query(`
    INSERT INTO pricing_rules
      (price_per_minute, reservation_fee, effective_from, set_by_user_id)
    VALUES ($1, $2, $3, $4)
    RETURNING pricing_rule_id, price_per_minute, reservation_fee,
              effective_from, set_by_user_id
  `, values);
  return rows[0];
}

async function listPromotions() {
  const { rows } = await pool.query(`
    SELECT p.promotion_id, p.title, p.description, p.discount_percent,
           p.valid_from::text AS valid_from, p.valid_to::text AS valid_to, p.is_active,
           COALESCE(json_agg(json_build_object(
             'membership_level_id', ml.membership_level_id,
             'name', ml.name,
             'min_rides', ml.min_rides
           ) ORDER BY ml.min_rides) FILTER (WHERE ml.membership_level_id IS NOT NULL), '[]') AS membership_levels
    FROM promotions p
    LEFT JOIN promotion_levels pl ON pl.promotion_id = p.promotion_id
    LEFT JOIN membership_levels ml ON ml.membership_level_id = pl.membership_level_id
    GROUP BY p.promotion_id
    ORDER BY p.promotion_id
  `);
  return rows;
}

async function createPromotion({ title, description, discount_percent, valid_from, valid_to, is_active = true }) {
  if (!title) throw new HttpError(400, 'title is required');
  if (discount_percent === undefined) throw new HttpError(400, 'discount_percent is required');
  if (!valid_from) throw new HttpError(400, 'valid_from is required');
  if (!valid_to) throw new HttpError(400, 'valid_to is required');

  const discount = Number(discount_percent);
  if (!Number.isFinite(discount) || discount <= 0 || discount > 100) {
    throw new HttpError(400, 'discount_percent must be greater than 0 and at most 100');
  }
  if (typeof is_active !== 'boolean') {
    throw new HttpError(400, 'is_active must be a boolean');
  }

  const { rows } = await pool.query(`
    INSERT INTO promotions
      (title, description, discount_percent, valid_from, valid_to, is_active)
    VALUES ($1, $2, $3, $4, $5, $6)
    RETURNING promotion_id, title, description, discount_percent,
              valid_from, valid_to, is_active
  `, [title, description ?? null, discount, valid_from, valid_to, is_active]);
  return rows[0];
}

async function setPromotionStatus(promotionId, isActive) {
  if (typeof isActive !== 'boolean') {
    throw new HttpError(400, 'is_active must be a boolean');
  }
  const { rows } = await pool.query(`
    UPDATE promotions SET is_active = $2
    WHERE promotion_id = $1
    RETURNING promotion_id, title, description, discount_percent,
              valid_from, valid_to, is_active
  `, [promotionId, isActive]);
  if (!rows[0]) throw new HttpError(404, 'Promotion not found');
  return rows[0];
}

async function attachPromotionLevel(promotionId, membershipLevelId) {
  const { rows } = await pool.query(`
    INSERT INTO promotion_levels (promotion_id, membership_level_id)
    VALUES ($1, $2)
    RETURNING promotion_id, membership_level_id
  `, [promotionId, membershipLevelId]);
  return rows[0];
}

async function detachPromotionLevel(promotionId, membershipLevelId) {
  const { rows } = await pool.query(`
    DELETE FROM promotion_levels
    WHERE promotion_id = $1 AND membership_level_id = $2
    RETURNING promotion_id, membership_level_id
  `, [promotionId, membershipLevelId]);
  if (!rows[0]) throw new HttpError(404, 'Promotion membership-level link not found');
  return rows[0];
}

async function listMembershipLevels() {
  const { rows } = await pool.query(`
    SELECT membership_level_id, name, min_rides
    FROM membership_levels
    ORDER BY min_rides
  `);
  return rows;
}

async function editMembershipLevel(membershipLevelId, { name, min_rides }) {
  const fields = [];
  const values = [];

  if (name !== undefined) {
    if (!name) throw new HttpError(400, 'name cannot be empty');
    values.push(name);
    fields.push(`name = $${values.length}`);
  }

  if (min_rides !== undefined) {
    const rides = Number(min_rides);
    if (!Number.isInteger(rides) || rides < 0) {
      throw new HttpError(400, 'min_rides must be a non-negative integer');
    }
    values.push(rides);
    fields.push(`min_rides = $${values.length}`);
  }

  if (!fields.length) throw new HttpError(400, 'name or min_rides is required');

  values.push(membershipLevelId);
  const { rows } = await pool.query(`
    UPDATE membership_levels
    SET ${fields.join(', ')}
    WHERE membership_level_id = $${values.length}
    RETURNING membership_level_id, name, min_rides
  `, values);
  if (!rows[0]) throw new HttpError(404, 'Membership level not found');
  return rows[0];
}

async function listRiderMembershipCheck() {
  const { rows } = await pool.query(`
    SELECT user_id, rider, completed_rides, level_by_rides
    FROM rider_membership_check
    ORDER BY user_id
  `);
  return rows;
}

module.exports = {
  listPricingRules,
  createPricingRule,
  listPromotions,
  createPromotion,
  setPromotionStatus,
  attachPromotionLevel,
  detachPromotionLevel,
  listMembershipLevels,
  editMembershipLevel,
  listRiderMembershipCheck,
};
