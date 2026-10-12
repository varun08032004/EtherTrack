import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  const result = await pool.query('SELECT id FROM users LIMIT 5');
  console.log('Users:', result.rows);
  await pool.end();
}

main().catch(console.error).finally(() => process.exit(0));