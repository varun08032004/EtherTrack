require('dotenv').config();
const {safeQuery, pool} = require('../../../db/pool.js');

async function main() {
  // Check public.users table
  const r = await safeQuery(`SELECT id, email FROM public.users LIMIT 10`);
  console.log('public.users:', r.rows);
  
  // Check if our user exists
  const r2 = await safeQuery(`SELECT id FROM public.users WHERE id = 'c83408a5-926c-4c45-b9c8-48e1c35d3c20'`);
  console.log('Our user exists in public.users:', r2.rows.length > 0);
  
  await pool.end();
}

main().catch(console.error);