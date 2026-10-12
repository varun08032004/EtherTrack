require('dotenv').config();
const {safeQuery, pool} = require('../../../db/pool.js');

async function main() {
  const r = await safeQuery(`SELECT * FROM migrations ORDER BY applied_at DESC LIMIT 20`);
  console.log('Applied migrations:', JSON.stringify(r.rows, null, 2));
  await pool.end();
}

main().catch(console.error);