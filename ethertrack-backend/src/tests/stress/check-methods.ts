import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  const result = await pool.query('SELECT template_id, template_code FROM methodology_templates');
  console.log('Methodology templates:');
  for (const row of result.rows) {
    console.log(`  ${row.template_id} | ${row.template_code}`);
  }
  await pool.end();
}

main().catch(console.error);