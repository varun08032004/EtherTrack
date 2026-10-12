import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  const result = await pool.query('SELECT unit_code, dimension FROM units WHERE is_active = TRUE ORDER BY unit_code');
  console.log('Units:', result.rows.map(r => r.unit_code + ' -> ' + r.dimension).join(', '));
  await pool.end();
}

main().catch(e => { console.error(e); process.exit(1); });