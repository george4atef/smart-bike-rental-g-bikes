/** Reservation controller. The rider id always comes from the token. */
const svc = require('../services/reservation.service');

const wrap = (fn, status = 200) => async (req, res, next) => {
  try {
    res.status(status).json(await fn(req));
  } catch (err) {
    next(err);
  }
};

/** POST /api/reservations */
exports.reserve = wrap((req) => svc.reserve(req.user.id, Number((req.body ?? {}).bike_id)), 201);
/** GET /api/reservations/active */
exports.active = wrap(async (req) => ({ reservation: await svc.active(req.user.id) }));
/** GET /api/reservations */
exports.history = wrap((req) => svc.history(req.user.id));
/** DELETE /api/reservations/:id */
exports.cancel = wrap((req) => svc.cancel(req.user.id, Number(req.params.id)));
