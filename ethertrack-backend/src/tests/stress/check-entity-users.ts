require('dotenv').config();
const {safeQuery, pool} = require('../../../db/pool.js');

async function main() {
  const r = await safeQuery(`
    SELECT column_name, data_type 
    FROM information_schema.columns 
    WHERE table_name = 'entity_users' 
    ORDER BY ordinal_position
  `);
  console.log('entity_users columns:', JSON.stringify(r.rows, null, 2));
  
  const r2 = await safeQuery(`
    SELECT column_name, data_type 
    FROM information_schema.columns 
    WHERE table_name = 'organizations' 
    ORDER BY ordinal_position
  `);
  console.log('organizations columns:', JSON.stringify(r2.rows, null, 2));
  
  await pool.end();
}

main().catch(console.error);