/**
 * Rental controller.
 */
const rentalService = require('../services/rental.service');

/** POST /api/rentals/:id/end - JWT. Dock the bike and settle the ride. */
async function end(req, res, next) {
  try {
    res.json(await rentalService.endRental(req.params.id, req.user.id, req.body));
  } catch (err) {
    next(err);
  }
}

/** GET /api/rentals/history - JWT. The caller's past rides. */
async function history(req, res, next) {
  try {
    res.json(await rentalService.history(req.user.id));
  } catch (err) {
    next(err);
  }
}

/** GET /api/rentals/active - JWT. The caller's ride in progress, or null. */
async function active(req, res, next) {
  try {
    res.json(await rentalService.active(req.user.id));
  } catch (err) {
    next(err);
  }
}

module.exports = { end, history, active };
