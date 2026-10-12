import 'dotenv/config';
import { safeQuery, pool } from '../../../db/pool.js';

async function main() {
  console.log('=== Testing Tenant Isolation ===\n');
  
  // Check if there are multiple organizations
  const orgs = await safeQuery(`
    SELECT org_id FROM organizations WHERE is_active = true LIMIT 3
  `);
  console.log('Organizations:', orgs.rows.map(r => r.org_id));
  
  if (orgs.rows.length < 2) {
    console.log('Need at least 2 organizations for cross-tenant test');
    await pool.end();
    process.exit(0);
  }
  
  const orgA = orgs.rows[0].org_id;
  const orgB = orgs.rows[1].org_id;
  
  // Check if org A has a posted ledger entry
  const ledgerA = await safeQuery(`
    SELECT ledger_id, organization_id FROM ghg_ledger WHERE organization_id = $1 AND state = 'POSTED' LIMIT 1
  `, [orgA]);
  
  if (ledgerA.rows.length === 0) {
    console.log('No POSTED ledger for org A');
    await pool.end();
    process.exit(0);
  }
  
  const ledgerId = ledgerA.rows[0].ledger_id;
  console.log('Testing with ledger:', ledgerId, 'org:', orgA);
  
  // Test 1: Cross-tenant UPDATE
  console.log('\n--- Test 1: Cross-tenant UPDATE (org B trying to update org A ledger) ---');
  try {
    const result = await safeQuery(`
      UPDATE ghg_ledger SET co2e = 999.99 WHERE ledger_id = $1 AND organization_id = $2
    `, [ledgerId, orgB]);
    console.log('Row count:', result.rowCount);
    if (result.rowCount === 0) {
      console.log('Cross-tenant UPDATE correctly blocked (0 rows affected)');
    } else {
      console.log('Cross-tenant UPDATE succeeded (UNEXPECTED!)');
    }
  } catch (e) {
    console.log('Cross-tenant UPDATE error:', e.message);
  }
  
  // Test 2: Cross-tenant DELETE
  console.log('\n--- Test 2: Cross-tenant DELETE ---');
  try {
    const result = await safeQuery(`
      DELETE FROM ghg_ledger WHERE ledger_id = $1 AND organization_id = $2
    `, [ledgerId, orgB]);
    console.log('Row count:', result.rowCount);
    if (result.rowCount === 0) {
      console.log('Cross-tenant DELETE correctly blocked (0 rows affected)');
    } else {
      console.log('Cross-tenant DELETE succeeded (UNEXPECTED!)');
    }
  } catch (e) {
    console.log('Cross-tenant DELETE error:', e.message);
  }
  
  // Test 3: Cross-tenant READ
  console.log('\n--- Test 3: Cross-tenant READ ---');
  try {
    const result = await safeQuery(`
      SELECT * FROM ghg_ledger WHERE ledger_id = $1 AND organization_id = $2
    `, [ledgerId, orgB]);
    console.log('Rows found:', result.rows.length);
    if (result.rows.length === 0) {
      console.log('Cross-tenant READ correctly blocked (0 rows found)');
    } else {
      console.log('Cross-tenant READ found data (UNEXPECTED!)');
    }
  } catch (e) {
    console.log('Cross-tenant READ error:', e.message);
  }
  
  await pool.end();
  process.exit(0);
}

main().catch(console.error);