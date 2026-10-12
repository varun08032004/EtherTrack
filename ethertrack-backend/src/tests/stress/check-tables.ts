require('dotenv').config();
const {safeQuery, pool} = require('../../../db/pool.js');

async function main() {
  const r = await safeQuery(`SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`);
  console.log('Tables:', r.rows.map(t => t.tablename));
  await pool.end();
}

main().catch(console.error);