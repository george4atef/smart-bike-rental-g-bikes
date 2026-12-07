/**
 * /api/reports
 *
 * Any rider may file a report; only an admin may read or close them.
 */
const router = require('express').Router();
const ctrl = require('../controllers/report.controller');
const { authenticate, authorize } = require('../middleware/auth');

router.post('/', authenticate, ctrl.create); // US-21 report a damaged bike
router.get('/', authenticate, authorize('admin'), ctrl.list); // US-24 all reports
router.patch('/:id/resolve', authenticate, authorize('admin'), ctrl.resolve); // US-24

module.exports = router;
