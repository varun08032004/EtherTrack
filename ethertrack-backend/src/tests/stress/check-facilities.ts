import 'dotenv/config';
import { safeQuery, pool } from '../../../db/pool.js';

async function main() {
    const r = await safeQuery('SELECT * FROM facilities LIMIT 10');
    console.log('Facilities:', JSON.stringify(r.rows, null, 2));
    await pool.end();
    process.exit(0);
}

main();