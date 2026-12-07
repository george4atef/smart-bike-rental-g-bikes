/**
 * Report and admin-statistics controller.
 */
const reportService = require('../services/report.service');

/** POST /api/reports - JWT. 201 with the filed report. */
async function create(req, res, next) {
  try {
    res.status(201).json(await reportService.create(req.user.id, req.body));
  } catch (err) {
    next(err);
  }
}

/** GET /api/reports - admin. Optional ?status=OPEN|RESOLVED. */
async function list(req, res, next) {
  try {
    res.json(await reportService.list(req.query));
  } catch (err) {
    next(err);
  }
}

/** PATCH /api/reports/:id/resolve - admin. Close a report. */
async function resolve(req, res, next) {
  try {
    // Default: the bike stays out of service unless the admin says otherwise.
    const returnToService = req.body.return_to_service === true;
    res.json(await reportService.resolve(req.params.id, req.user.id, returnToService));
  } catch (err) {
    next(err);
  }
}

/** GET /api/admin/stats - admin. Fleet statistics. */
async function fleetStats(req, res, next) {
  try {
    res.json(await reportService.fleetStats());
  } catch (err) {
    next(err);
  }
}

module.exports = { create, list, resolve, fleetStats };
