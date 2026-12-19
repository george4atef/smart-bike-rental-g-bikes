/**
 * The Express application: middleware that runs for every request, the
 * routers mounted under /api, and the error handler that ends every
 * failed request.
 *
 * Kept separate from server.js so the app can be required without opening
 * a port.
 */
const express = require('express');
const cors = require('cors');

const routes = require('./routes');
const errorHandler = require('./middleware/errorHandler');

const app = express();

// The React front end calls this API from another origin. In production set
// CORS_ORIGIN to the deployed front end address (comma separated if several);
// without it every origin is allowed, which is fine for local development.
const allowedOrigins = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim())
  : true;
app.use(cors({ origin: allowedOrigins }));

// Parse JSON request bodies into req.body.
app.use(express.json());

// Liveness check, outside /api and open to anyone.
app.get('/health', (req, res) => res.json({ status: 'ok' }));

// Every endpoint of the project lives under /api.
app.use('/api', routes);

// Nothing matched: a real 404 in the same JSON shape as every other error.
app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
});

// Must be last: Express treats a four-argument function as the error handler.
app.use(errorHandler);

module.exports = app;
