import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  const r = await pool.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'reporting_periods' ORDER BY ordinal_position");
  console.log('reporting_periods:');
  console.log(r.rows);
  
  const r2 = await pool.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'id' ORDER BY ordinal_position");
  console.log('\nusers (id):');
  console.log(r2.rows);
  
  await pool.end();
}

main().catch(console.error);