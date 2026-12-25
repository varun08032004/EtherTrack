const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

(async () => {
  const client = await pool.connect();
  try {
    // Check all emission factors
    const factors = await client.query(`
      SELECT factor_code, name, factor_value, unit_numerator, unit_denominator, ghg_scope, geography, source, source_version
      FROM emission_factors
      ORDER BY ghg_scope, factor_code
    `);
    
    console.log('=== ALL EMISSION FACTORS ===\n');
    for (const f of factors.rows) {
      console.log(`  ${f.factor_code}: ${f.factor_value} ${f.unit_numerator}/${f.unit_denominator} (scope ${f.ghg_scope}, ${f.geography}, ${f.source} ${f.source_version})`);
    }
    
  } finally { client.release(); await pool.end(); }
})();