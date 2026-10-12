import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  const r = await pool.query("SELECT COUNT(*) FROM ghg_ledger WHERE state = 'POSTED'");
  console.log('POSTED ledger entries:', r.rows[0].count);
  
  const r2 = await pool.query("SELECT * FROM ghg_ledger WHERE state = 'POSTED' LIMIT 5");
  console.log('\nSample ledger entries:');
  for (const row of r2.rows) {
    console.log(`  ${row.ledger_id} | calc: ${row.calculation_id} | org: ${row.organization_id} | co2e: ${row.co2e} | state: ${row.state}`);
  }
  
  await pool.end();
}

main().catch(console.error);