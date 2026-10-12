require('dotenv').config();
const {safeQuery, pool} = require('../../../db/pool.js');

async function main() {
  // Check emission factor values
  const r = await safeQuery(`
    SELECT factor_code, factor_value, unit_numerator, unit_denominator, geography
    FROM emission_factors 
    WHERE is_active = true
    ORDER BY factor_value DESC
    LIMIT 20
  `);
  console.log('Top emission factors by value:', JSON.stringify(r.rows, null, 2));
  
  await pool.end();
}

main().catch(console.error);