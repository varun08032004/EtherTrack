import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  const result = await pool.query('SELECT category_code, suggested_factor_id, ghg_scope FROM activity_categories');
  console.log('Activity Categories:');
  for (const row of result.rows) {
    console.log(`  ${row.category_code} | factor: ${row.suggested_factor_id} | scope: ${row.ghg_scope}`);
  }
  await pool.end();
}

main().catch(console.error);