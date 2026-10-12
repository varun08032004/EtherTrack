const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function main() {
  const result = await pool.query("SELECT indexname FROM pg_indexes WHERE tablename = 'ghg_audit_log'");
  console.log('ghg_audit_log indexes:');
  result.rows.forEach(c => console.log(' ', c.indexname));
  await pool.end();
}

main().catch(e => { console.error(e); pool.end(); });