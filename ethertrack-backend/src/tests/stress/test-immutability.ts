import 'dotenv/config';
import { safeQuery, pool } from '../../../db/pool.js';

async function main() {
  console.log('=== Testing Immutability Trigger ===\n');
  
  // Get a posted ledger entry
  const ledger = await safeQuery(`
    SELECT ledger_id, co2e, state FROM ghg_ledger WHERE state = 'POSTED' LIMIT 1
  `);
  
  if (ledger.rows.length === 0) {
    console.log('No POSTED ledger entries found');
    await pool.end();
    process.exit(0);
  }
  
  const ledgerId = ledger.rows[0].ledger_id;
  console.log('Testing with ledger:', ledgerId);
  
  // Test 1: Try to UPDATE immutable field
  console.log('\n--- Test 1: Update immutable field (co2e) ---');
  try {
    await safeQuery(`UPDATE ghg_ledger SET co2e = 999.99 WHERE ledger_id = $1`, [ledgerId]);
    console.log('UPDATE succeeded (UNEXPECTED!)');
  } catch (e) {
    console.log('UPDATE blocked (expected):', e.message);
  }
  
  // Test 2: Try to DELETE
  console.log('\n--- Test 2: Delete ledger entry ---');
  try {
    await safeQuery(`DELETE FROM ghg_ledger WHERE ledger_id = $1`, [ledgerId]);
    console.log('DELETE succeeded (UNEXPECTED!)');
  } catch (e) {
    console.log('DELETE blocked (expected):', e.message);
  }
  
  // Test 3: Valid state transition (POSTED -> REVERSED)
  console.log('\n--- Test 3: Valid state transition POSTED -> REVERSED ---');
  try {
    await safeQuery(`
      UPDATE ghg_ledger 
      SET state = 'REVERSED', reversal_reason = 'Test reversal' 
      WHERE ledger_id = $1
    `, [ledgerId]);
    console.log('REVERSAL succeeded');
    
    // Verify
    const check = await safeQuery(`SELECT state, reversal_reason FROM ghg_ledger WHERE ledger_id = $1`, [ledgerId]);
    console.log('New state:', check.rows[0].state, 'Reason:', check.rows[0].reversal_reason);
  } catch (e) {
    console.log('REVERSAL blocked:', e.message);
  }
  
  // Test 4: Try to modify REVERSED entry
  console.log('\n--- Test 4: Modify REVERSED entry (should fail) ---');
  try {
    await safeQuery(`UPDATE ghg_ledger SET co2e = 888.88 WHERE ledger_id = $1`, [ledgerId]);
    console.log('UPDATE succeeded (UNEXPECTED!)');
  } catch (e) {
    console.log('UPDATE blocked (expected):', e.message);
  }
  
  // Test 5: Try to transition REVERSED -> POSTED (should fail)
  console.log('\n--- Test 5: Invalid state transition REVERSED -> POSTED ---');
  try {
    await safeQuery(`UPDATE ghg_ledger SET state = 'POSTED' WHERE ledger_id = $1`, [ledgerId]);
    console.log('Transition succeeded (UNEXPECTED!)');
  } catch (e) {
    console.log('Transition blocked (expected):', e.message);
  }
  
  await pool.end();
  process.exit(0);
}

main().catch(console.error);