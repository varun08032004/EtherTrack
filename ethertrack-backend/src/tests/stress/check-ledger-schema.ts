require('dotenv').config();
const {safeQuery, pool} = require('../../../db/pool.js');

async function main() {
  // Check ghg_ledger schema
  const r1 = await safeQuery(`
    SELECT column_name, data_type, is_nullable, column_default
    FROM information_schema.columns 
    WHERE table_name = 'ghg_ledger' 
    ORDER BY ordinal_position
  `);
  console.log('ghg_ledger schema:', JSON.stringify(r1.rows, null, 2));
  
  // Check ghg_ledger_chain schema
  const r2 = await safeQuery(`
    SELECT column_name, data_type, is_nullable, column_default
    FROM information_schema.columns 
    WHERE table_name = 'ghg_ledger_chain' 
    ORDER BY ordinal_position
  `);
  console.log('\nghg_ledger_chain schema:', JSON.stringify(r2.rows, null, 2));
  
  // Check ghg_audit_log schema
  const r3 = await safeQuery(`
    SELECT column_name, data_type, is_nullable, column_default
    FROM information_schema.columns 
    WHERE table_name = 'ghg_audit_log' 
    ORDER BY ordinal_position
  `);
  console.log('\nghg_audit_log schema:', JSON.stringify(r3.rows, null, 2));
  
  // Check emission_calculations schema
  const r4 = await safeQuery(`
    SELECT column_name, data_type, is_nullable, column_default
    FROM information_schema.columns 
    WHERE table_name = 'emission_calculations' 
    ORDER BY ordinal_position
  `);
  console.log('\nemission_calculations schema:', JSON.stringify(r4.rows, null, 2));
  
  await pool.end();
}

main().catch(console.error);