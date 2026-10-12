import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  const r = await pool.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND (table_name LIKE '%ledger%' OR table_name LIKE '%ghg%')");
  console.log(r.rows);
  await pool.end();
}

main().catch(console.error);