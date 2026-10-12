require('dotenv').config();
const {safeQuery, pool} = require('../../../db/pool.js');

async function main() {
  // Check ghg_ledger_chain constraints
  const r = await safeQuery(`
    SELECT conname, pg_get_constraintdef(oid) as definition
    FROM pg_constraint
    WHERE conrelid = 'ghg_ledger_chain'::regclass
  `);
  console.log('ghg_ledger_chain constraints:', JSON.stringify(r.rows, null, 2));
  
  await pool.end();
}

main().catch(console.error);