/**
 * PostgreSQL connection pool.
 *
 * Every service imports this one pool rather than opening its own
 * connection. pool.query() borrows a connection and returns it again;
 * pool.connect() hands out a client you keep for a transaction and must
 * release yourself (see bike.service.js).
 */
const { Pool } = require('pg');

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

// Without this, a dropped connection in the idle pool crashes the process.
pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err.message);
});

module.exports = pool;
