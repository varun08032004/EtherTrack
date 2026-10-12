import 'dotenv/config';
import { safeQuery, pool } from '../../../db/pool.js';

async function main() {
    // Check the reconciliation view definition
    const r1 = await safeQuery(`
        SELECT pg_get_viewdef('ghg_ledger_reconciliation', true) as definition
    `);
    console.log('Reconciliation view:', JSON.stringify(r1.rows[0], null, 2));
    
    await pool.end();
    process.exit(0);
}

main();