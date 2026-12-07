/**
 * /api/auth - the only two public endpoints in the API.
 * Everything else requires the token these return.
 */
const router = require('express').Router();
const ctrl = require('../controllers/auth.controller');

router.post('/register', ctrl.register); // US-01 create an account
router.post('/login', ctrl.login); // US-03 log in

module.exports = router;
