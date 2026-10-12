require('dotenv').config();
const {safeQuery, pool} = require('../../../db/pool.js');

async function main() {
  // Check emission_factor_versions schema
  const r = await safeQuery(`
    SELECT column_name FROM information_schema.columns 
    WHERE table_name = 'emission_factor_versions' 
    ORDER BY ordinal_position
  `);
  console.log('emission_factor_versions columns:', r.rows.map(r => r.column_name));
  
  // Check one backfilled calculation
  const calc = await safeQuery(`
    SELECT ec.calculation_id, ec.factor_version_id, ec.factor_code,
           ef.factor_id, ef.factor_code
    FROM emission_calculations ec
    JOIN emission_factors ef ON ef.factor_code = ec.factor_code
    WHERE ec.calculation_id = 'ef2e2209-9c31-4951-941d-c97ce2c4d038'
  `);
  console.log('Calculation factor info:', JSON.stringify(calc.rows[0], null, 2));
  
  // Check ledger
  const ledger = await safeQuery(`
    SELECT gl.calculation_id, gl.factor_id, gl.factor_version_id, gl.factor_code
    FROM ghg_ledger gl
    WHERE gl.calculation_id = 'ef2e2209-9c31-4951-941d-c97ce2c4d038'
  `);
  console.log('Ledger factor info:', JSON.stringify(ledger.rows[0], null, 2));
  
  await pool.end();
}

main().catch(console.error);