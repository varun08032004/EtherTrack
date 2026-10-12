import 'dotenv/config';
import { safeQuery, pool } from '../../../db/pool.js';

async function main() {
    // Check emission_calculations statuses
    const r1 = await safeQuery('SELECT status, count(*) as cnt FROM emission_calculations GROUP BY status ORDER BY cnt DESC');
    console.log('Emission calculations by status:', JSON.stringify(r1.rows, null, 2));
    
    // Check a few ledger entries that don't match
    const r2 = await safeQuery('SELECT calculation_id FROM ghg_ledger WHERE calculation_id NOT IN (SELECT calculation_id FROM emission_calculations) LIMIT 5');
    console.log('Orphaned ledger entries:', JSON.stringify(r2.rows, null, 2));
    
    await pool.end();
    process.exit(0);
}

main();