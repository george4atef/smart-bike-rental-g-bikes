/**
 * Auth controller: read the request, call the service, send the response.
 * No SQL and no business rules live here.
 */
const authService = require('../services/auth.service');

/** POST /api/auth/register - public. 201 with the new user and a token. */
async function register(req, res, next) {
  try {
    const result = await authService.register(req.body);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

/** POST /api/auth/login - public. 200 with the user and a token. */
async function login(req, res, next) {
  try {
    const result = await authService.login(req.body);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

module.exports = { register, login };
