import 'dotenv/config';
import { safeQuery, pool } from '../../../db/pool.js';

async function main() {
    // Check the status of calculations referenced in the ledger
    const r1 = await safeQuery(`
        SELECT ec.status, count(*) as cnt
        FROM ghg_ledger gl
        LEFT JOIN emission_calculations ec ON ec.calculation_id = gl.calculation_id
        WHERE gl.state = 'POSTED'
        GROUP BY ec.status
        ORDER BY cnt DESC
    `);
    console.log('Ledger entries by emission_calculations status:', JSON.stringify(r1.rows, null, 2));
    
    // Check a few specific ledger entries
    const r2 = await safeQuery(`
        SELECT gl.calculation_id, ec.status, ec.calculation_id as ec_calc_id
        FROM ghg_ledger gl
        LEFT JOIN emission_calculations ec ON ec.calculation_id = gl.calculation_id
        WHERE gl.state = 'POSTED'
        LIMIT 5
    `);
    console.log('Sample ledger entries with emission_calculations:', JSON.stringify(r2.rows, null, 2));
    
    await pool.end();
    process.exit(0);
}

main();