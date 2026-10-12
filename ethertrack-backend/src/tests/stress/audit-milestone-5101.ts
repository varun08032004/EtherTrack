import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  console.log('=== AUDITING DATABASE STATE FOR MILESTONE 5.10.1 ===\n');
  
  // 1. Check the actual function
  const func = await pool.query(`
    SELECT 
      p.proname,
      pg_get_function_arguments(p.oid) as args,
      pg_get_function_result(p.oid) as returns,
      pg_get_functiondef(p.oid) as body
    FROM pg_proc p
    WHERE p.proname = 'post_calculation_to_ghg_ledger'
  `);
  console.log('=== ACTUAL DB FUNCTION: post_calculation_to_ghg_ledger ===');
  if (func.rows.length > 0) {
    console.log('Name:', func.rows[0].proname);
    console.log('Arguments:', func.rows[0].args);
    console.log('Returns:', func.rows[0].returns);
    console.log('\nFull Function Definition:');
    console.log(func.rows[0].body);
  } else {
    console.log('FUNCTION NOT FOUND');
  }
  
  // 2. Check function parameters via information_schema
  const params = await pool.query(`
    SELECT 
      p.parameter_name, 
      p.data_type, 
      p.parameter_mode, 
      p.ordinal_position,
      p.parameter_default
    FROM information_schema.parameters p
    JOIN pg_proc ON pg_proc.proname = p.specific_name
    WHERE p.specific_name = 'post_calculation_to_ghg_ledger'
    ORDER BY p.ordinal_position
  `);
  console.log('\n=== FUNCTION PARAMETERS (information_schema) ===');
  for (const row of params.rows) {
    console.log(`  ${row.ordinal_position}: ${row.parameter_name} ${row.data_type} ${row.parameter_mode} ${row.parameter_default ? 'DEFAULT ' + row.parameter_default : ''}`);
  }
  
  // 2. Check ghg_ledger table
  const ledgerCols = await pool.query(`
    SELECT column_name, data_type, column_default, is_nullable
    FROM information_schema.columns
    WHERE table_name = 'ghg_ledger'
    ORDER BY ordinal_position
  `);
  console.log('\n=== ghg_ledger TABLE ===');
  for (const row of ledgerCols.rows) {
    console.log(`  ${row.column_name} ${row.data_type} ${row.is_nullable === 'NO' ? 'NOT NULL' : ''} ${row.column_default ? 'DEFAULT ' + row.column_default : ''}`);
  }
  
  // 3. Check ghg_ledger_chain
  const chainCols = await pool.query(`
    SELECT column_name, data_type, column_default, is_nullable
    FROM information_schema.columns
    WHERE table_name = 'ghg_ledger_chain'
    ORDER BY ordinal_position
  `);
  console.log('\n=== ghg_ledger_chain TABLE ===');
  for (const row of chainCols.rows) {
    console.log(`  ${row.column_name} ${row.data_type} ${row.is_nullable === 'NO' ? 'NOT NULL' : ''} ${row.column_default ? 'DEFAULT ' + row.column_default : ''}`);
  }
  
  // 3. Check ghg_audit_log
  const auditCols = await pool.query(`
    SELECT column_name, data_type, column_default, is_nullable
    FROM information_schema.columns
    WHERE table_name = 'ghg_audit_log'
    ORDER BY ordinal_position
  `);
  console.log('\n=== ghg_audit_log TABLE ===');
  for (const row of auditCols.rows) {
    console.log(`  ${row.column_name} ${row.data_type} ${row.is_nullable === 'NO' ? 'NOT NULL' : ''} ${row.column_default ? 'DEFAULT ' + row.column_default : ''}`);
  }
  
  // 4. Check reconciliation view
  const view = await pool.query(`
    SELECT * FROM ghg_ledger_reconciliation
  `);
  console.log('\n=== ghg_ledger_reconciliation VIEW ===');
  console.log(view.rows[0]);
  
  // 5. Check migration status
  const migrations = await pool.query(`
    SELECT version, name, applied_at
    FROM schema_migrations
    ORDER BY version
  `);
  console.log('\n=== APPLIED MIGRATIONS ===');
  for (const row of migrations.rows) {
    console.log(`  ${row.version}: ${row.name} (${row.applied_at})`);
  }
  
  // 6. Check current counts
  const counts = await pool.query(`
    SELECT 
      (SELECT COUNT(*) FROM emission_calculations WHERE status = 'SUCCESS') as calc_success,
      (SELECT COUNT(*) FROM ghg_ledger WHERE state = 'POSTED') as ledger_posted,
      (SELECT COUNT(*) FROM ghg_ledger) as ledger_total,
      (SELECT COUNT(*) FROM ghg_ledger_chain) as chain_total,
      (SELECT COUNT(*) FROM ghg_audit_log) as audit_total
  `);
  console.log('\n=== CURRENT COUNTS ===');
  console.log(counts.rows[0]);
  
  await pool.end();
}

main().catch(console.error);