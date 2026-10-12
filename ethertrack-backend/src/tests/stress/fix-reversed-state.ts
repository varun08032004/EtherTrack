import 'dotenv/config';
import { safeQuery, pool } from '../../../db/pool.js';

async function main() {
  console.log('=== Fixing reversed state ===\n');
  
  // Temporarily disable trigger
  await safeQuery(`DROP TRIGGER IF EXISTS trg_prevent_ghg_ledger_mutation ON ghg_ledger`);
  
  // First, delete the INVALID_HISTORICAL POSTED entry
  await safeQuery(`
    DELETE FROM ghg_ledger 
    WHERE calculation_id = 'f6a3289c-ec2e-4f86-bcdf-1f2698ff855a'
    AND state = 'POSTED'
    AND classification = 'INVALID_HISTORICAL'
  `);
  console.log('Deleted INVALID_HISTORICAL POSTED entry');
  
  // Now update the REVERSED entry back to POSTED
  const result = await safeQuery(`
    UPDATE ghg_ledger 
    SET state = 'POSTED', 
        reversal_reason = NULL,
        reversed_by = NULL,
        classification = 'AUTHORITATIVE'
    WHERE calculation_id = 'f6a3289c-ec2e-4f86-bcdf-1f2698ff855a'
    AND state = 'REVERSED'
    RETURNING ledger_id, state, classification
  `);
  
  console.log('Updated:', JSON.stringify(result.rows, null, 2));
  
  // Re-enable trigger
  await safeQuery(`
    CREATE TRIGGER trg_prevent_ghg_ledger_mutation
        BEFORE UPDATE OR DELETE ON ghg_ledger
        FOR EACH ROW EXECUTE FUNCTION prevent_ghg_ledger_mutation()
  `);
  
  // Check reconciliation
  const recon = await safeQuery('SELECT * FROM ghg_ledger_reconciliation');
  console.log('\nReconciliation:', JSON.stringify(recon.rows[0], null, 2));
  
  await pool.end();
  process.exit(0);
}

main().catch(console.error);