/**
 * Registration, login and token handling (US-01, US-02, US-03, US-04).
 *
 * index.js mounts this at /api/auth, so '/login' below is served at
 * /api/auth/login.
 *
 * Every handler does the same three things: read the request, call one
 * service function, send the result. No SQL and no rules live here. Errors
 * are passed to next(), which reaches middleware/errorHandler.js.
 */
const router = require('express').Router();

const authService = require('../services/auth.service');
const { authenticate } = require('../middleware/auth');

/**
 * There is no SMS gateway in this project, so a code that is only ever
 * written to the database could never be read by the rider testing the app.
 * Outside production the code is returned in the response instead; in
 * production this must be replaced by a real SMS send, and the code must
 * never leave the server.
 */
const exposeCodes = process.env.NODE_ENV !== 'production';

/** POST /api/auth/register - create a rider account and send a phone code. */
router.post('/register', async (req, res, next) => {
  try {
    const { username, password, phone_number } = req.body ?? {};
    const { user, code } = await authService.register({ username, password, phone_number });

    res.status(201).json({
      user,
      message: 'Account created. Verify your phone number to finish signing up.',
      ...(exposeCodes && { verification_code: code }),
    });
  } catch (err) {
    next(err);
  }
});

/** POST /api/auth/verify-phone - confirm the code that was sent (US-02). */
router.post('/verify-phone', async (req, res, next) => {
  try {
    const { username, code } = req.body ?? {};
    await authService.verifyPhone({ username, code });

    res.json({ message: 'Phone number verified' });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/resend-code - issue a new code.
 *
 * Answers the same way whether or not the username exists, so it cannot be
 * used to find out which accounts are registered.
 */
router.post('/resend-code', async (req, res, next) => {
  try {
    const { username } = req.body ?? {};
    const code = await authService.resendCode(username);

    res.json({
      message: 'If that account exists and is unverified, a new code has been sent.',
      ...(exposeCodes && code && { verification_code: code }),
    });
  } catch (err) {
    next(err);
  }
});

/** POST /api/auth/login - exchange a username and password for a JWT. */
router.post('/login', async (req, res, next) => {
  try {
    const { username, password } = req.body ?? {};
    const { token, user } = await authService.login({ username, password });

    res.json({ token, user });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/auth/me - the signed-in user.
 *
 * Read from the database rather than from the token, so a role or status
 * changed after the token was issued is reflected straight away.
 */
router.get('/me', authenticate, async (req, res, next) => {
  try {
    res.json({ user: await authService.getById(req.user.id) });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
