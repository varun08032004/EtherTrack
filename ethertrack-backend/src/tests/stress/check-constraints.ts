require('dotenv').config();
const {safeQuery, pool} = require('../../../db/pool.js');

async function main() {
  // Check triggers on ghg_ledger
  const r1 = await safeQuery(`
    SELECT tgname, pg_get_triggerdef(oid) as definition
    FROM pg_trigger
    WHERE tgrelid = 'ghg_ledger'::regclass
    AND NOT tgisinternal
  `);
  console.log('ghg_ledger triggers:', JSON.stringify(r1.rows, null, 2));
  
  // Check indexes on ghg_ledger
  const r2 = await safeQuery(`
    SELECT indexname, indexdef
    FROM pg_indexes
    WHERE tablename = 'ghg_ledger'
  `);
  console.log('\nghg_ledger indexes:', JSON.stringify(r2.rows, null, 2));
  
  // Check constraints on ghg_ledger
  const r3 = await safeQuery(`
    SELECT conname, pg_get_constraintdef(oid) as definition
    FROM pg_constraint
    WHERE conrelid = 'ghg_ledger'::regclass
  `);
  console.log('\nghg_ledger constraints:', JSON.stringify(r3.rows, null, 2));
  
  // Check foreign keys on ghg_ledger
  const r4 = await safeQuery(`
    SELECT
      tc.constraint_name,
      tc.table_name,
      kcu.column_name,
      ccu.table_name AS foreign_table_name,
      ccu.column_name AS foreign_column_name
    FROM information_schema.table_constraints AS tc
    JOIN information_schema.key_column_usage AS kcu
      ON tc.constraint_name = kcu.constraint_name
      AND tc.table_schema = kcu.table_schema
    JOIN information_schema.constraint_column_usage AS ccu
      ON ccu.constraint_name = tc.constraint_name
      AND ccu.table_schema = tc.table_schema
    WHERE tc.constraint_type = 'FOREIGN KEY'
    AND tc.table_name = 'ghg_ledger'
  `);
  console.log('\nghg_ledger foreign keys:', JSON.stringify(r4.rows, null, 2));
  
  // Check triggers on emission_calculations
  const r5 = await safeQuery(`
    SELECT tgname, pg_get_triggerdef(oid) as definition
    FROM pg_trigger
    WHERE tgrelid = 'emission_calculations'::regclass
    AND NOT tgisinternal
  `);
  console.log('\nemission_calculations triggers:', JSON.stringify(r5.rows, null, 2));
  
  // Check constraints on emission_calculations
  const r6 = await safeQuery(`
    SELECT conname, pg_get_constraintdef(oid) as definition
    FROM pg_constraint
    WHERE conrelid = 'emission_calculations'::regclass
  `);
  console.log('\nemission_calculations constraints:', JSON.stringify(r6.rows, null, 2));
  
  // Check ghg_ledger_reconciliation view definition
  const r7 = await safeQuery(`
    SELECT pg_get_viewdef('ghg_ledger_reconciliation', true) as definition
  `);
  console.log('\nghg_ledger_reconciliation view:', JSON.stringify(r7.rows[0], null, 2));
  
  await pool.end();
}

main().catch(console.error);