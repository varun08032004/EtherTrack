require('dotenv').config();
const {safeQuery, pool} = require('../../../db/pool.js');

async function main() {
  // Check counts in key tables
  const tables = ['ghg_ledger', 'ghg_ledger_chain', 'ghg_audit_log', 'emission_calculations', 'calculation_audit_events'];
  
  for (const table of tables) {
    const r = await safeQuery(`SELECT count(*) as cnt FROM ${table}`);
    console.log(`${table}: ${r.rows[0].cnt}`);
  }
  
  // Check emission_calculations by status
  const r1 = await safeQuery(`SELECT status, count(*) as cnt FROM emission_calculations GROUP BY status ORDER BY cnt DESC`);
  console.log('\nemission_calculations by status:', JSON.stringify(r1.rows, null, 2));
  
  // Check ghg_ledger by state
  const r2 = await safeQuery(`SELECT state, count(*) as cnt FROM ghg_ledger GROUP BY state ORDER BY cnt DESC`);
  console.log('\nghg_ledger by state:', JSON.stringify(r2.rows, null, 2));
  
  // Check calculation_audit_events by event_type
  const r3 = await safeQuery(`SELECT event_type, count(*) as cnt FROM calculation_audit_events GROUP BY event_type ORDER BY cnt DESC`);
  console.log('\ncalculation_audit_events by event_type:', JSON.stringify(r3.rows, null, 2));
  
  // Check ghg_ledger_chain
  const r4 = await safeQuery(`SELECT action, count(*) as cnt FROM ghg_ledger_chain GROUP BY action ORDER BY cnt DESC`);
  console.log('\nghg_ledger_chain by action:', JSON.stringify(r4.rows, null, 2));
  
  // Check ghg_audit_log
  const r5 = await safeQuery(`SELECT action, count(*) as cnt FROM ghg_audit_log GROUP BY action ORDER BY cnt DESC`);
  console.log('\nghg_audit_log by action:', JSON.stringify(r5.rows, null, 2));
  
  await pool.end();
}

main().catch(console.error);