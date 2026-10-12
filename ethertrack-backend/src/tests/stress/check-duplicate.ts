require('dotenv').config();
const {safeQuery, pool} = require('../../../db/pool.js');

async function main() {
  // Check the duplicate
  const r = await safeQuery(`
    SELECT gl.calculation_id, gl.factor_version_id, gl.classification, gl.ledger_id,
           ec.factor_version_id as ec_factor_version_id
    FROM ghg_ledger gl
    LEFT JOIN emission_calculations ec ON ec.calculation_id = gl.calculation_id
    WHERE gl.calculation_id = 'f6a3289c-ec2e-4f86-bcdf-1f2698ff855a'
  `);
  console.log('Duplicate entry:', JSON.stringify(r.rows, null, 2));
  
  // Check if it already has an authoritative entry
  const r2 = await safeQuery(`
    SELECT gl.calculation_id, gl.factor_version_id, gl.classification, gl.ledger_id,
           ec.factor_version_id as ec_factor_version_id
    FROM ghg_ledger gl
    LEFT JOIN emission_calculations ec ON ec.calculation_id = gl.calculation_id
    WHERE gl.calculation_id = 'f6a3289c-ec2e-4f86-bcdf-1f2698ff855a'
    AND gl.classification = 'AUTHORITATIVE'
  `);
  console.log('Authoritative version:', JSON.stringify(r2.rows, null, 2));
  
  await pool.end();
}

main().catch(console.error);