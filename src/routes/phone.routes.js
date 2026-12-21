/** /api/phone - verify the account's phone number (US-02). */
const router = require('express').Router();
const ctrl = require('../controllers/phone.controller');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

router.get('/', ctrl.status);
router.post('/send-code', ctrl.sendCode);
router.post('/verify', ctrl.verify);

module.exports = router;
