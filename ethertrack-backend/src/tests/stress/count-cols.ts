import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  const result = await pool.query('SELECT COUNT(*) as cnt FROM information_schema.columns WHERE table_name = \'emission_factors\'');
  console.log('Column count:', result.rows[0].cnt);
  await pool.end();
}

main().catch(console.error);