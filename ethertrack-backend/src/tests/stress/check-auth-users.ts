require('dotenv').config();
const {safeQuery, pool} = require('../../../db/pool.js');

async function main() {
  // Check auth.users table
  const r = await safeQuery(`SELECT id, email FROM auth.users LIMIT 10`);
  console.log('auth.users:', r.rows);
  
  // Check if our user exists
  const r2 = await safeQuery(`SELECT id FROM auth.users WHERE id = 'c83408a5-926c-4c45-b9c8-48e1c35d3c20'`);
  console.log('Our user exists:', r2.rows.length > 0);
  
  await pool.end();
}

main().catch(console.error);