/**
 * Mounts every module's router under /api.
 *
 * app.js does app.use('/api', routes), so a path declared as '/me' in
 * user.routes.js is served at /api/users/me.
 */
const router = require('express').Router();

router.use('/auth', require('./auth.routes'));
router.use('/users', require('./user.routes'));
router.use('/wallet', require('./wallet.routes'));
router.use('/verifications', require('./verification.routes'));
router.use('/reservations', require('./reservation.routes'));
router.use('/phone', require('./phone.routes'));
router.use('/stations', require('./station.routes'));
router.use('/bikes', require('./bike.routes'));
router.use('/rentals', require('./rental.routes'));
router.use('/reports', require('./report.routes'));
router.use('/admin', require('./admin.routes'));

module.exports = router;
