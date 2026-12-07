/**
 * /api/rentals
 *
 * /history and /active are declared before /:id/end so that the literal
 * paths are matched before anything that looks like an id.
 */
const router = require('express').Router();
const ctrl = require('../controllers/rental.controller');
const { authenticate } = require('../middleware/auth');

router.get('/history', authenticate, ctrl.history); // US-22 past rides
router.get('/active', authenticate, ctrl.active);
router.post('/:id/end', authenticate, ctrl.end); // US-14 return, lock, CO2 + kcal

module.exports = router;
