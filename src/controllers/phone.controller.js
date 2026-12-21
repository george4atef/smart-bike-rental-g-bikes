/** Phone verification controller. */
const svc = require('../services/phone.service');

const wrap = (fn, status = 200) => async (req, res, next) => {
  try {
    res.status(status).json(await fn(req));
  } catch (err) {
    next(err);
  }
};

/** GET /api/phone */
exports.status = wrap((req) => svc.status(req.user.id));
/** POST /api/phone/send-code */
exports.sendCode = wrap((req) => svc.sendCode(req.user.id), 201);
/** POST /api/phone/verify */
exports.verify = wrap((req) => svc.verify(req.user.id, (req.body ?? {}).code));
