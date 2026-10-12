import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  const result = await pool.query('SELECT column_name FROM information_schema.columns WHERE table_name = \'units\' ORDER BY ordinal_position');
  console.log('Columns:', result.rows.map(r => r.column_name).join(', '));
  await pool.end();
}

main().catch(e => { console.error(e); process.exit(1); });