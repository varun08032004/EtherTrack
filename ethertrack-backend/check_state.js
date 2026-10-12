const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function main() {
  // Check if migrations 078 and 079 are in schema_migrations
  const result = await pool.query("SELECT * FROM schema_migrations WHERE version IN ('078', '079')");
  if (result.rows.length === 0) {
    console.log('Migrations 078 and 079 NOT found in schema_migrations - need to apply');
  } else {
    result.rows.forEach(c => console.log('Found:', c.version, c.name, c.applied_at));
  }
  
  // Check if R134A is already fixed
  const r134a = await pool.query("SELECT factor_code, factor_value, unit_numerator, unit_denominator FROM emission_factors WHERE factor_code = 'REFRIGERANT_R134A_IPCC_2006'");
  console.log('R134A current state:', r134a.rows[0]);
  
  // Check if audit log index exists
  const idx = await pool.query("SELECT indexname FROM pg_indexes WHERE tablename = 'ghg_audit_log' AND indexname = 'idx_ghg_audit_log_scope_created_at'");
  console.log('Audit log index exists:', idx.rows.length > 0);
  
  await pool.end();
}

main().catch(e => { console.error(e); pool.end(); });