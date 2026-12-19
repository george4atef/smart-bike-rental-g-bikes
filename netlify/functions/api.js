/**
 * Netlify Function that runs the whole Express API.
 *
 * netlify.toml rewrites /api/* to this function, so the React app and the
 * API share one address (no CORS problems). Settings come from the Netlify
 * environment: DATABASE_URL, JWT_SECRET, DEVICE_KEY, JWT_EXPIRES_IN.
 */
const serverless = require('serverless-http');
const app = require('../../src/app');

module.exports.handler = serverless(app, {
  // Netlify may report the function path in front of the real one.
  basePath: '/.netlify/functions/api',
});
