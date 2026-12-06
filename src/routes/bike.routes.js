/**
 * /api/bikes
 *
 * Three different callers reach this router, each with its own middleware:
 *   authenticate               any signed-in rider or admin
 *   authenticate + authorize   admins only
 *   deviceAuth                 the bike's own lock or GPS unit, which has
 *                              no account and sends x-device-key instead
 */
const router = require('express').Router();
const ctrl = require('../controllers/bike.controller');
const { authenticate, authorize } = require('../middleware/auth');
const deviceAuth = require('../middleware/deviceAuth');

// Device endpoints come first: their paths are more specific than /:id and
// they must not accidentally be matched by a JWT-protected route.
router.get('/:id/lock-status', deviceAuth, ctrl.lockStatus); // lock polls: open or shut?
router.post('/:id/location', deviceAuth, ctrl.reportLocation); // device writes lat, lng

router.get('/', authenticate, ctrl.list); // list and filter
router.get('/:id', authenticate, ctrl.getOne);
router.get('/:id/location', authenticate, ctrl.getLocation); // US-09 app reads lat, lng

router.post('/:id/unlock', authenticate, authorize('rider'), ctrl.unlock); // US-08

router.post('/', authenticate, authorize('admin'), ctrl.create); // US-25 add bike + QR
router.patch('/:id/status', authenticate, authorize('admin'), ctrl.updateStatus); // US-24

module.exports = router;
