import 'dotenv/config';
import { safeQuery, pool } from '../../../db/pool.js';

async function main() {
    // Check the status of calculations referenced in the ledger (recent)
    const r1 = await safeQuery(`
        SELECT ec.status, count(*) as cnt
        FROM ghg_ledger gl
        LEFT JOIN emission_calculations ec ON ec.calculation_id = gl.calculation_id
        WHERE gl.state = 'POSTED'
        AND gl.posted_at > NOW() - INTERVAL '1 hour'
        GROUP BY ec.status
        ORDER BY cnt DESC
    `);
    console.log('Recent ledger entries by emission_calculations status:', JSON.stringify(r1.rows, null, 2));
    
    // Check total calculations by status
    const r2 = await safeQuery('SELECT status, count(*) as cnt FROM emission_calculations GROUP BY status ORDER BY cnt DESC');
    console.log('All emission_calculations by status:', JSON.stringify(r2.rows, null, 2));
    
    await pool.end();
    process.exit(0);
}

main();