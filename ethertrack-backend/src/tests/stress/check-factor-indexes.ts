require('dotenv').config();
const {safeQuery, pool} = require('../../../db/pool.js');

async function main() {
  // Check indexes on emission_factors
  const r = await safeQuery(`
    SELECT indexname, indexdef
    FROM pg_indexes
    WHERE tablename = 'emission_factors'
  `);
  console.log('emission_factors indexes:', JSON.stringify(r.rows, null, 2));
  
  // Check indexes on emission_factor_versions
  const r2 = await safeQuery(`
    SELECT indexname, indexdef
    FROM pg_indexes
    WHERE tablename = 'emission_factor_versions'
  `);
  console.log('\nemission_factor_versions indexes:', JSON.stringify(r2.rows, null, 2));
  
  // Check indexes on activity_categories
  const r3 = await safeQuery(`
    SELECT indexname, indexdef
    FROM pg_indexes
    WHERE tablename = 'activity_categories'
  `);
  console.log('\nactivity_categories indexes:', JSON.stringify(r3.rows, null, 2));
  
  await pool.end();
}

main().catch(console.error);