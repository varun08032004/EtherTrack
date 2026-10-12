import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  const result = await pool.query('SELECT * FROM units WHERE unit_code = \'km\'');
  console.log('km unit:', JSON.stringify(result.rows[0], null, 2));
  await pool.end();
}

main().catch(e => { console.error(e); process.exit(1); });