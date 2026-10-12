require('dotenv').config();
const {safeQuery, pool} = require('../../../db/pool.js');

async function main() {
  // Check a few backfilled entries
  const r = await safeQuery(`
    SELECT gl.calculation_id, gl.factor_version_id, gl.factor_id, gl.classification,
           ec.factor_version_id as ec_factor_version_id,
           ec.status
    FROM ghg_ledger gl
    LEFT JOIN emission_calculations ec ON ec.calculation_id = gl.calculation_id
    WHERE gl.posted_by = 'c83408a5-926c-4c45-b9c8-48e1c35d3c20'
    AND gl.classification = 'AUTHORITATIVE'
    LIMIT 5
  `);
  console.log('Authoritative entries:', JSON.stringify(r.rows, null, 2));
  
  // Check a non-authoritative backfilled entry
  const r2 = await safeQuery(`
    SELECT gl.calculation_id, gl.factor_version_id, gl.factor_id, gl.classification,
           ec.factor_version_id as ec_factor_version_id,
           ec.status
    FROM ghg_ledger gl
    LEFT JOIN emission_calculations ec ON ec.calculation_id = gl.calculation_id
    WHERE gl.posted_by = 'c83408a5-926c-4c45-b9c8-48e1c35d3c20'
    AND gl.classification != 'AUTHORITATIVE'
    LIMIT 5
  `);
  console.log('Non-authoritative backfilled:', JSON.stringify(r2.rows, null, 2));
  
  await pool.end();
}

main().catch(console.error);