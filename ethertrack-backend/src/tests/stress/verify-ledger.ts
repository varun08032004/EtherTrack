import 'dotenv/config';
import { safeQuery, pool } from '../../../db/pool.js';

async function main() {
    // Check the ledger entry
    const r1 = await safeQuery('SELECT * FROM ghg_ledger WHERE calculation_id = $1', ['7548da7d-0c0f-4b45-9b9e-81c53c9fbeaf']);
    console.log('Ledger entry:', JSON.stringify(r1.rows[0], null, 2));
    
    // Check reconciliation
    const r2 = await safeQuery('SELECT * FROM ghg_ledger_reconciliation');
    console.log('Reconciliation:', JSON.stringify(r2.rows[0], null, 2));
    
    await pool.end();
    process.exit(0);
}

main();