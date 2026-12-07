/**
 * /api/verifications - national ID checks (US-05, US-06).
 *
 * A rider submits and reads their own attempts; only an admin sees the queue
 * or decides an attempt.
 */
const router = require('express').Router();
const ctrl = require('../controllers/verification.controller');
const { authenticate, authorize } = require('../middleware/auth');

router.post('/', authenticate, ctrl.submit); // US-05 submit, US-06 retry
router.get('/me', authenticate, ctrl.mine);

router.get('/pending', authenticate, authorize('admin'), ctrl.pending);
router.patch('/:id', authenticate, authorize('admin'), ctrl.decide);

module.exports = router;
