import 'dotenv/config';
import { safeQuery, pool } from '../../../db/pool.js';

async function main() {
  // Find the unposted calculation
  const r = await safeQuery(`
    SELECT calculation_id FROM emission_calculations 
    WHERE status = 'SUCCESS' 
    AND calculation_id NOT IN (
      SELECT calculation_id FROM ghg_ledger 
      WHERE state = 'POSTED' AND classification = 'AUTHORITATIVE'
    )
  `);
  console.log('Unposted calculation:', JSON.stringify(r.rows, null, 2));
  
  // Check if it has a ledger entry but non-authoritative
  if (r.rows.length > 0) {
    const calcId = r.rows[0].calculation_id;
    const r2 = await safeQuery(`
      SELECT gl.calculation_id, gl.state, gl.classification
      FROM ghg_ledger gl
      WHERE gl.calculation_id = $1
    `, [calcId]);
    console.log('Ledger entries for this calc:', JSON.stringify(r2.rows, null, 2));
  }
  
  await pool.end();
}

main().catch(console.error);