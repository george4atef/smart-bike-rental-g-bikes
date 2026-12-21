/**
 * User controller. Every handler acts on req.user.id, the id the
 * authenticate middleware took from the token, so one rider can never read
 * or change another rider's profile by passing a different id.
 */
const userService = require('../services/user.service');

/** GET /api/users/me - JWT. The caller's own profile. */
async function getMe(req, res, next) {
  try {
    res.json(await userService.getProfile(req.user.id));
  } catch (err) {
    next(err);
  }
}

/** PATCH /api/users/me - JWT. Update own name and phone number. */
async function updateMe(req, res, next) {
  try {
    res.json(await userService.updateProfile(req.user.id, req.body));
  } catch (err) {
    next(err);
  }
}

/** GET /api/users/me/stats - JWT. Lifetime km, CO2 and kcal totals. */
async function getMyStats(req, res, next) {
  try {
    res.json(await userService.getStats(req.user.id));
  } catch (err) {
    next(err);
  }
}

/** POST /api/users/me/password - JWT. Change own password. */
async function changePassword(req, res, next) {
  try {
    res.json(await userService.changePassword(req.user.id, req.body));
  } catch (err) {
    next(err);
  }
}

/** GET /api/users/me/membership - JWT. Level, progress and open promotions. */
async function getMyMembership(req, res, next) {
  try {
    res.json(await require('../services/membership.service').summary(req.user.id));
  } catch (err) {
    next(err);
  }
}

module.exports = { getMe, updateMe, getMyStats, changePassword, getMyMembership };
