import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  const result = await pool.query(`
    SELECT column_name, data_type, is_nullable 
    FROM information_schema.columns 
    WHERE table_name = 'units' 
    ORDER BY ordinal_position
  `);
  console.log('Units table columns:');
  for (const row of result.rows) {
    console.log(`  ${row.column_name} | ${row.data_type} | nullable: ${row.is_nullable}`);
  }
  await pool.end();
}

main().catch(console.error);