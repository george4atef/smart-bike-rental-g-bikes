/**
 * Bike controller.
 */
const bikeService = require('../services/bike.service');

/** GET /api/bikes - JWT. Optional filters: status, station_id, type, available. */
async function list(req, res, next) {
  try {
    res.json(await bikeService.list(req.query));
  } catch (err) {
    next(err);
  }
}

/** GET /api/bikes/:id - JWT. */
async function getOne(req, res, next) {
  try {
    res.json(await bikeService.getById(req.params.id));
  } catch (err) {
    next(err);
  }
}

/** POST /api/bikes - admin. 201 with the bike and its printable QR code. */
async function create(req, res, next) {
  try {
    res.status(201).json(await bikeService.create(req.body));
  } catch (err) {
    next(err);
  }
}

/** PATCH /api/bikes/:id/status - admin. Maintenance or back in service. */
async function updateStatus(req, res, next) {
  try {
    res.json(await bikeService.updateStatus(req.params.id, req.body.status));
  } catch (err) {
    next(err);
  }
}

/** POST /api/bikes/:id/unlock - rider. 201 with the rental and UNLOCK command. */
async function unlock(req, res, next) {
  try {
    const result = await bikeService.unlockAndStartTrip(
      req.params.id,
      req.user.id,
      req.body.qr_payload,
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

/** GET /api/bikes/:id/lock-status - device key. Polled by the lock. */
async function lockStatus(req, res, next) {
  try {
    res.json(await bikeService.getLockStatus(req.params.id));
  } catch (err) {
    next(err);
  }
}

/** POST /api/bikes/:id/location - device key. The GPS unit reports a position. */
async function reportLocation(req, res, next) {
  try {
    res.json(await bikeService.updateLocation(req.params.id, req.body));
  } catch (err) {
    next(err);
  }
}

/** GET /api/bikes/:id/location - JWT. The app reads the position. */
async function getLocation(req, res, next) {
  try {
    res.json(await bikeService.getLocation(req.params.id));
  } catch (err) {
    next(err);
  }
}

module.exports = {
  list,
  getOne,
  create,
  updateStatus,
  unlock,
  lockStatus,
  reportLocation,
  getLocation,
};
