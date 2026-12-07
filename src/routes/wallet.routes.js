/**
 * /api/wallet - the signed-in rider's own wallet.
 *
 * No route takes a user id: it always comes from the token, so one rider can
 * never read or spend another's balance.
 */
const router = require('express').Router();
const ctrl = require('../controllers/wallet.controller');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

router.get('/', ctrl.getMine); // US-10 balance
router.get('/transactions', ctrl.transactions); // the rider's own ledger
router.post('/top-up', ctrl.topUp); // US-10 Visa top-up
router.get('/unpaid', ctrl.unpaid); // US-13 what is owed
router.post('/pay/:rentalId', ctrl.pay); // US-12 settle a ride

module.exports = router;
