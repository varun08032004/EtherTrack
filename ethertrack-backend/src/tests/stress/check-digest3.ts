require('dotenv').config();
const {safeQuery, pool} = require('../../../db/pool.js');

async function main() {
  // Check pgcrypto functions
  const r = await safeQuery(`
    SELECT proname, pg_get_function_identity_arguments(p.oid) as args
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public' OR n.nspname = 'pg_catalog'
    AND (proname LIKE '%sha%' OR proname LIKE '%digest%' OR proname LIKE '%md5%' OR proname = 'encode')
    ORDER BY proname
  `);
  console.log('Available functions:', JSON.stringify(r.rows, null, 2));
  
  // Try using sha256 with bytea
  try {
    const r2 = await safeQuery(`SELECT sha256('test'::bytea)`);
    console.log('sha256(bytea):', r2.rows[0]);
  } catch (e) {
    console.log('sha256(bytea) failed:', e.message);
  }
  
  // Try digest with bytea
  try {
    const r3 = await safeQuery(`SELECT encode(digest('test'::bytea, 'sha256'), 'hex')`);
    console.log('digest(bytea, sha256):', r3.rows[0]);
  } catch (e) {
    console.log('digest(bytea, sha256) failed:', e.message);
  }
  
  // Try md5
  try {
    const r4 = await safeQuery(`SELECT md5('test')`);
    console.log('md5:', r4.rows[0]);
  } catch (e) {
    console.log('md5 failed:', e.message);
  }
  
  await pool.end();
}

main().catch(console.error);