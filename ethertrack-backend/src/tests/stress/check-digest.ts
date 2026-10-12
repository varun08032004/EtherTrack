require('dotenv').config();
const {safeQuery, pool} = require('../../../db/pool.js');

async function main() {
  // Check if pgcrypto is installed
  const r = await safeQuery(`SELECT * FROM pg_extension WHERE extname = 'pgcrypto'`);
  console.log('pgcrypto installed:', r.rows.length > 0);
  
  // Check available functions
  const r2 = await safeQuery(`
    SELECT proname FROM pg_proc 
    WHERE proname IN ('digest', 'md5', 'sha256', 'encode')
  `);
  console.log('Available functions:', r2.rows);
  
  // Try md5
  try {
    const r3 = await safeQuery(`SELECT md5('test')`);
    console.log('md5 works:', r3.rows[0]);
  } catch (e) {
    console.log('md5 failed:', e.message);
  }
  
  // Try sha256 from pgcrypto if available
  try {
    const r4 = await safeQuery(`SELECT encode(digest('test', 'sha256'), 'hex')`);
    console.log('digest sha256 works:', r4.rows[0]);
  } catch (e) {
    console.log('digest sha256 failed:', e.message);
  }
  
  await pool.end();
}

main().catch(console.error);