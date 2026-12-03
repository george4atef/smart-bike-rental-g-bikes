/**
 * Entry point: load configuration, prove the database is reachable, listen.
 *
 * dotenv must run before anything that reads process.env, so it is the very
 * first line. The API refuses to start on an unreachable database: a server
 * answering requests it cannot fulfil is harder to debug than one that
 * never came up.
 */
require('dotenv').config();

const app = require('./app');
const pool = require('./config/db');

const PORT = process.env.PORT || 3000;

// Fail fast if pgAdmin's server is unreachable.
pool
  .query('SELECT NOW()')
  .then(() => {
    app.listen(PORT, () => console.log(`API on :${PORT}`));
  })
  .catch((err) => {
    console.error('DB connection failed:', err.message);
    process.exit(1);
  });
