/**
 * Station controller.
 */
const stationService = require('../services/station.service');

/** GET /api/stations - JWT. All stations with available bikes and free docks. */
async function list(req, res, next) {
  try {
    res.json(await stationService.listWithOccupancy());
  } catch (err) {
    next(err);
  }
}

/** GET /api/stations/:id - JWT. One station. */
async function getOne(req, res, next) {
  try {
    res.json(await stationService.getById(req.params.id));
  } catch (err) {
    next(err);
  }
}

/** POST /api/stations - admin. 201 with the new station. */
async function create(req, res, next) {
  try {
    res.status(201).json(await stationService.create(req.body));
  } catch (err) {
    next(err);
  }
}

module.exports = { list, getOne, create };
