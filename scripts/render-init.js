/**
 * One-time database setup for hosting (Render).
 *
 * Runs the schema files in order, but only when the database is still empty,
 * so it is safe to run on every start. Used by the start command in render.yaml.
 */
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const FILES = [
  '01_create_tables.sql',
  '02_constraints_indexes.sql',
  '03_seed_data.sql',
  '04_milestone3_migration.sql',
  '05_demo_accounts.sql',
];

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const { rows } = await pool.query("SELECT to_regclass('public.users') AS t");
    if (rows[0].t) {
      console.log('Database already set up, skipping.');
      return;
    }
    for (const f of FILES) {
      const sql = fs.readFileSync(path.join(__dirname, '..', 'schema', f), 'utf8');
      await pool.query(sql);
      console.log('Loaded', f);
    }
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Database setup failed:', err.message);
  process.exit(1);
});
