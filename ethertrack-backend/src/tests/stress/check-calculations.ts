import 'dotenv/config';
import { safeQuery, pool } from '../../../db/pool.js';

async function main() {
    const r = await safeQuery('SELECT * FROM emission_calculations WHERE status = \'SUCCESS\' LIMIT 1');
    console.log('Columns:', r.fields.map(f => f.name));
    console.log('Row:', JSON.stringify(r.rows[0], null, 2));
    await pool.end();
    process.exit(0);
}

main();