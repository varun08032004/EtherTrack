require('dotenv').config();
const {safeQuery, pool} = require('../../../db/pool.js');

async function main() {
  const r = await safeQuery(`
    SELECT column_name, data_type, numeric_precision, numeric_scale
    FROM information_schema.columns 
    WHERE table_name = 'ghg_ledger_chain' 
    ORDER BY ordinal_position
  `);
  console.log('ghg_ledger_chain schema:', JSON.stringify(r.rows, null, 2));
  
  await pool.end();
}

main().catch(console.error);