/**
 * /api/reservations - the signed-in rider's own bike holds (US-16, US-17, US-18).
 */
const router = require('express').Router();
const ctrl = require('../controllers/reservation.controller');
const { authenticate, authorize } = require('../middleware/auth');

router.use(authenticate, authorize('rider'));

router.post('/', ctrl.reserve); // US-16 reserve and pay the fee
router.get('/active', ctrl.active); // US-17 the hold in force, with seconds left
router.get('/', ctrl.history);
router.delete('/:id', ctrl.cancel); // US-18 cancel and get the fee back

module.exports = router;
