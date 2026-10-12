import 'dotenv/config';
import { safeQuery, pool } from '../../../db/pool.js';

async function main() {
  // Check all scope 2 authoritative entries vs calculations
  const r = await safeQuery(`
    SELECT ec.calculation_id, ec.co2e as calc_co2e, gl.co2e as ledger_co2e,
           (ec.co2e - gl.co2e) as diff
    FROM emission_calculations ec
    JOIN ghg_ledger gl ON gl.calculation_id = ec.calculation_id
    WHERE ec.status = 'SUCCESS'
    AND gl.state = 'POSTED'
    AND gl.classification = 'AUTHORITATIVE'
    AND ec.org_id = '00000000-0000-0000-0000-000000000001'
    AND ec.ghg_scope = 2
    ORDER BY diff DESC
  `);
  console.log('All scope 2 differences:', JSON.stringify(r.rows, null, 2));
  
  await pool.end();
}

main().catch(console.error);