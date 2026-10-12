require('dotenv').config();
const {safeQuery, pool} = require('../../../db/pool.js');

async function main() {
  // Check reconciliation view
  const r1 = await safeQuery(`SELECT * FROM ghg_ledger_reconciliation`);
  console.log('Reconciliation:', JSON.stringify(r1.rows[0], null, 2));
  
  // Check orphaned ledger entries (those not linked to SUCCESS calculations)
  const r2 = await safeQuery(`
    SELECT gl.calculation_id, gl.state, ec.status
    FROM ghg_ledger gl
    LEFT JOIN emission_calculations ec ON ec.calculation_id = gl.calculation_id
    WHERE gl.state = 'POSTED'
    AND (ec.status IS NULL OR ec.status != 'SUCCESS')
    ORDER BY gl.posted_at DESC
    LIMIT 20
  `);
  console.log('\nSample orphaned ledger entries:', JSON.stringify(r2.rows, null, 2));
  
  // Count orphaned
  const r3 = await safeQuery(`
    SELECT COUNT(*) as cnt
    FROM ghg_ledger gl
    LEFT JOIN emission_calculations ec ON ec.calculation_id = gl.calculation_id
    WHERE gl.state = 'POSTED'
    AND (ec.status IS NULL OR ec.status != 'SUCCESS')
  `);
  console.log('\nTotal orphaned:', r3.rows[0].cnt);
  
  // Count valid (linked to SUCCESS)
  const r4 = await safeQuery(`
    SELECT COUNT(*) as cnt
    FROM ghg_ledger gl
    JOIN emission_calculations ec ON ec.calculation_id = gl.calculation_id
    WHERE gl.state = 'POSTED'
    AND ec.status = 'SUCCESS'
  `);
  console.log('\nValid authoritative entries:', r4.rows[0].cnt);
  
  // Check for duplicates by calculation_id
  const r5 = await safeQuery(`
    SELECT calculation_id, COUNT(*) as cnt
    FROM ghg_ledger
    WHERE state = 'POSTED'
    GROUP BY calculation_id
    HAVING COUNT(*) > 1
  `);
  console.log('\nDuplicate calculation_ids in ledger:', JSON.stringify(r5.rows, null, 2));
  
  // Check unposted SUCCESS calculations
  const r6 = await safeQuery(`
    SELECT calculation_id FROM emission_calculations 
    WHERE status = 'SUCCESS' 
    AND calculation_id NOT IN (SELECT calculation_id FROM ghg_ledger WHERE state = 'POSTED')
  `);
  console.log('\nUnposted SUCCESS calculations:', JSON.stringify(r6.rows, null, 2));
  
  await pool.end();
}

main().catch(console.error);