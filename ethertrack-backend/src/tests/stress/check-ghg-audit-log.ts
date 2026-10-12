import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  const r = await pool.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'ghg_audit_log' ORDER BY ordinal_position");
  console.log('ghg_audit_log:');
  console.log(r.rows);
  await pool.end();
}

main().catch(console.error);