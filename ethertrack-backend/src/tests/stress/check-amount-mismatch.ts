import 'dotenv/config';
import { safeQuery, pool } from '../../../db/pool.js';

async function main() {
  // Find the mismatch
  const r = await safeQuery(`
    SELECT ec.calculation_id, ec.co2e as calc_co2e, gl.co2e as ledger_co2e,
           (ec.co2e - gl.co2e) as diff
    FROM emission_calculations ec
    JOIN ghg_ledger gl ON gl.calculation_id = ec.calculation_id
    WHERE ec.status = 'SUCCESS'
    AND gl.state = 'POSTED'
    AND gl.classification = 'AUTHORITATIVE'
    AND ec.org_id = '00000000-0000-0000-0000-000000000001'
    AND ec.co2e IS DISTINCT FROM gl.co2e
  `);
  console.log('Amount mismatches:', JSON.stringify(r.rows, null, 2));
  
  // Check for duplicate calculation_ids in authoritative ledger
  const r2 = await safeQuery(`
    SELECT calculation_id, COUNT(*) as cnt
    FROM ghg_ledger
    WHERE state = 'POSTED'
    AND classification = 'AUTHORITATIVE'
    GROUP BY calculation_id
    HAVING COUNT(*) > 1
  `);
  console.log('Duplicate calculation_ids in authoritative ledger:', JSON.stringify(r2.rows, null, 2));
  
  await pool.end();
}

main().catch(console.error);