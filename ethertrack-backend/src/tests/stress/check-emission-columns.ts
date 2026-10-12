import 'dotenv/config';
import { safeQuery, pool } from '../../../db/pool.js';

async function main() {
    const r = await safeQuery(`
        SELECT column_name, column_default, is_nullable
        FROM information_schema.columns 
        WHERE table_name = 'emission_calculations' 
        ORDER BY ordinal_position
    `);
    r.rows.forEach((row, i) => console.log(i+1, row.column_name, row.column_default ? 'DEFAULT: ' + row.column_default : '', row.is_nullable));
    await pool.end();
    process.exit(0);
}

main();