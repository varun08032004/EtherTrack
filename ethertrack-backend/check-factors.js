const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
pool.query("SELECT factor_code, factor_value, unit_numerator, unit_denominator, ghg_scope, source FROM emission_factors WHERE is_active = TRUE AND (effective_to IS NULL OR effective_to >= CURRENT_DATE)").then(r => {
  console.log('EMISSION FACTORS:');
  r.rows.forEach(row => console.log(row));
  pool.end();
}).catch(e => console.error(e));