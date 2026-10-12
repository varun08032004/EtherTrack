const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function main() {
  const result = await pool.query("SELECT factor_code, factor_value, unit_numerator, unit_denominator FROM emission_factors WHERE factor_code LIKE 'REFRIGERANT%'");
  result.rows.forEach(c => console.log(c));
  await pool.end();
}

main().catch(e => { console.error(e); pool.end(); });