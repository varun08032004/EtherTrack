import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  const r = await pool.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'emission_calculations' AND (column_name LIKE '%_id' OR column_name = 'org_id')");
  console.log(r.rows);
  await pool.end();
}

main().catch(console.error);