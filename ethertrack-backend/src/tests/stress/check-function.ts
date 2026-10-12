import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  const r = await pool.query("SELECT routine_name FROM information_schema.routines WHERE routine_name = 'post_calculation_to_ghg_ledger'");
  console.log('Function exists:', r.rows.length > 0);
  console.log(r.rows);
  await pool.end();
}

main().catch(console.error);