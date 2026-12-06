/**
 * Starting, ending and paying for rides, and reservations.
 *
 * Placeholder router: index.js mounts it at /api/rentals, so this file must
 * exist for the API to start. It declares no endpoints yet.
 *
 * Replace the catch-all below with the real routes as the user stories
 * are implemented, for example:
 *
 *   router.post('/login', authController.login);
 */
const router = require('express').Router();

// Until the real endpoints land, any request here is answered with 501
// rather than falling through to the generic 404, so a caller can tell
// "not built yet" apart from "wrong URL".
router.use((req, res) => {
  res.status(501).json({
    error: `Not implemented: /api/rentals${req.path === '/' ? '' : req.path}`,
  });
});

module.exports = router;
