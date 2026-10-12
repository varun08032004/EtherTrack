import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  const r = await pool.query("SELECT constraint_name, constraint_type FROM information_schema.table_constraints WHERE table_name = 'users'");
  console.log('users constraints:');
  console.log(r.rows);
  
  const r2 = await pool.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'id'");
  console.log('\nusers id columns:');
  console.log(r2.rows);
  
  await pool.end();
}

main().catch(console.error);