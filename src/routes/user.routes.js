/**
 * /api/users - the signed-in rider's own record.
 * Every route needs a valid token; none of them takes a user id, because
 * the id always comes from the token.
 */
const router = require('express').Router();
const ctrl = require('../controllers/user.controller');
const { authenticate } = require('../middleware/auth');

router.get('/me', authenticate, ctrl.getMe); // own profile
router.patch('/me', authenticate, ctrl.updateMe); // update name, phone
router.get('/me/stats', authenticate, ctrl.getMyStats); // US-22 km, CO2, kcal
router.get('/me/membership', authenticate, ctrl.getMyMembership); // US-19, US-20 level and promotions
router.post('/me/password', authenticate, ctrl.changePassword); // change own password

module.exports = router;
