const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function main() {
  const result = await pool.query("SELECT factor_code, category, ghg_scope, geography, unit_numerator, unit_denominator FROM emission_factors WHERE is_active = true AND category IN ('PURCHASED_STEAM', 'UPSTREAM_TRANSPORT', 'BUSINESS_TRAVEL', 'WASTE_DISPOSAL')");
  console.log('Relevant factors:');
  result.rows.forEach(c => console.log('  ', c));
  await pool.end();
}

main().catch(e => { console.error(e); pool.end(); });