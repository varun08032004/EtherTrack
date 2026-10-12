import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  const result = await pool.query(`
    SELECT column_name, data_type 
    FROM information_schema.columns 
    WHERE table_name = 'activity_categories' 
    ORDER BY ordinal_position
  `);
  console.log('activity_categories columns:');
  for (const r of result.rows) {
    console.log(`  ${r.column_name}: ${r.data_type}`);
  }
  await pool.end();
}

main().catch(e => { console.error(e); process.exit(1); });