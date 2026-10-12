import 'dotenv/config';
import { safeQuery, pool } from '../../../db/pool.js';

async function main() {
  // Check if there's a POSTED entry for this calc
  const r = await safeQuery(`
    SELECT gl.calculation_id, gl.state, gl.classification, gl.ledger_id
    FROM ghg_ledger gl
    WHERE gl.calculation_id = 'f6a3289c-ec2e-4f86-bcdf-1f2698ff855a'
  `);
  console.log('All ledger entries:', JSON.stringify(r.rows, null, 2));
  
  await pool.end();
}

main().catch(console.error);