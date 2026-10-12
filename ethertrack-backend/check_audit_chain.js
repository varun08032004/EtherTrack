const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function main() {
  // Check indexes on ghg_audit_log and ghg_ledger_chain
  const auditIndexes = await pool.query("SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'ghg_audit_log'");
  console.log('ghg_audit_log indexes:');
  auditIndexes.rows.forEach(i => console.log('  ', i.indexname, ':', i.indexdef));
  
  const chainIndexes = await pool.query("SELECT indexname, indexdef FROM pg_indexes WHERE tablename = 'ghg_ledger_chain'");
  console.log('\nghg_ledger_chain indexes:');
  chainIndexes.rows.forEach(i => console.log('  ', i.indexname, ':', i.indexdef));
  
  // Check table schemas
  const auditCols = await pool.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'ghg_audit_log' ORDER BY ordinal_position");
  console.log('\nghg_audit_log columns:');
  auditCols.rows.forEach(c => console.log('  ', c.column_name, c.data_type));
  
  const chainCols = await pool.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'ghg_ledger_chain' ORDER BY ordinal_position");
  console.log('\nghg_ledger_chain columns:');
  chainCols.rows.forEach(c => console.log('  ', c.column_name, c.data_type));
  
  await pool.end();
}

main().catch(e => { console.error(e); pool.end(); });