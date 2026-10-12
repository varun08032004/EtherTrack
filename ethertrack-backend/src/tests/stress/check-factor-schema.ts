require('dotenv').config();
const {safeQuery, pool} = require('../../../db/pool.js');

async function main() {
  const r = await safeQuery(`
    SELECT column_name FROM information_schema.columns 
    WHERE table_name = 'emission_factors' 
    ORDER BY ordinal_position
  `);
  console.log('emission_factors columns:', r.rows.map(r => r.column_name));
  
  await pool.end();
}

main().catch(console.error);