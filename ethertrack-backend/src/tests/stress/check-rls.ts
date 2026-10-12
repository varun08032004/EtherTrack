require('dotenv').config();
const {safeQuery, pool} = require('../../../db/pool.js');

async function main() {
  // Check RLS policies on ghg_ledger
  const r = await safeQuery(`
    SELECT * FROM pg_policies WHERE tablename = 'ghg_ledger'
  `);
  console.log('Policies on ghg_ledger:', JSON.stringify(r.rows, null, 2));
  
  // Check RLS enabled
  const r2 = await safeQuery(`
    SELECT relrowsecurity FROM pg_class WHERE relname = 'ghg_ledger'
  `);
  console.log('RLS enabled on ghg_ledger:', r2.rows[0]);
  
  await pool.end();
}

main().catch(console.error);