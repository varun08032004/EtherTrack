require('dotenv').config();
const {safeQuery, pool} = require('../../../db/pool.js');

async function main() {
  // Try different ways to call digest
  const tests = [
    "SELECT encode(digest('test', 'sha256'), 'hex')",
    "SELECT encode(digest('test'::text, 'sha256'::text), 'hex')",
    "SELECT encode(sha256('test'), 'hex')",
    "SELECT sha256('test')",
  ];
  
  for (const test of tests) {
    try {
      const r = await safeQuery(test);
      console.log(`${test} => ${JSON.stringify(r.rows[0])}`);
    } catch (e) {
      console.log(`${test} => ERROR: ${e.message}`);
    }
  }
  
  await pool.end();
}

main().catch(console.error);