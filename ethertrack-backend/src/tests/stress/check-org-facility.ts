import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  const r = await pool.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'organizations' ORDER BY ordinal_position");
  console.log('organizations:');
  console.log(r.rows);
  
  const r2 = await pool.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'facilities' ORDER BY ordinal_position");
  console.log('\nfacilities:');
  console.log(r2.rows);
  
  const r3 = await pool.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'users' ORDER BY ordinal_position");
  console.log('\nusers:');
  console.log(r3.rows);
  
  await pool.end();
}

main().catch(console.error);