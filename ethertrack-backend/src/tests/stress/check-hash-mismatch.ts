require('dotenv').config();
const {safeQuery, pool} = require('../../../db/pool.js');

async function main() {
  // Check hash mismatch
  const r = await safeQuery(`
    SELECT ec.calculation_id, ec.calculation_hash, gl.calculation_hash as gl_hash
    FROM emission_calculations ec
    JOIN ghg_ledger gl ON gl.calculation_id = ec.calculation_id
    WHERE ec.status = 'SUCCESS'
    AND gl.state = 'POSTED'
    AND gl.classification = 'AUTHORITATIVE'
    AND ec.calculation_hash::text IS DISTINCT FROM gl.calculation_hash::text
  `);
  console.log('Hash mismatches:', JSON.stringify(r.rows, null, 2));
  
  await pool.end();
}

main().catch(console.error);