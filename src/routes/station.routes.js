/**
 * /api/stations
 *
 * Reading the map needs any signed-in account; changing it needs an admin.
 * The middleware chain runs left to right, so authorize always sees the
 * req.user that authenticate has just set.
 */
const router = require('express').Router();
const ctrl = require('../controllers/station.controller');
const { authenticate, authorize } = require('../middleware/auth');

router.get('/', authenticate, ctrl.list); // US-07 map with occupancy
router.get('/:id', authenticate, ctrl.getOne);
router.post('/', authenticate, authorize('admin'), ctrl.create); // US-25 add a station

module.exports = router;
