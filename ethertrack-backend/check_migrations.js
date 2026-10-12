const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function main() {
  const result = await pool.query("SELECT * FROM schema_migrations WHERE version IN ('078', '079')");
  result.rows.forEach(c => console.log(c.version, c.name, c.applied_at));
  await pool.end();
}

main().catch(e => { console.error(e); pool.end(); });