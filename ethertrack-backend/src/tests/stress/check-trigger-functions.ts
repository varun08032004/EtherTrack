require('dotenv').config();
const {safeQuery, pool} = require('../../../db/pool.js');

async function main() {
  // Check trigger functions
  const r1 = await safeQuery(`
    SELECT proname, prosrc
    FROM pg_proc
    WHERE proname IN ('prevent_ghg_ledger_mutation', 'prevent_calculation_mutation', 'update_ghg_ledger_updated_at', 'update_emission_calculations_updated_at')
  `);
  console.log('Trigger functions:', JSON.stringify(r1.rows, null, 2));
  
  await pool.end();
}

main().catch(console.error);