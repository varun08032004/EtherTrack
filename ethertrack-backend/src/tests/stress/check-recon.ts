require('dotenv').config();
const {safeQuery, pool} = require('../../../db/pool.js');

async function main() {
  // Check reconciliation view
  const r1 = await safeQuery(`SELECT * FROM ghg_ledger_reconciliation`);
  console.log('Reconciliation:', JSON.stringify(r1.rows[0], null, 2));
  
  await pool.end();
}

main().catch(console.error);