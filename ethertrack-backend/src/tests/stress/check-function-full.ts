import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  const r = await pool.query(`
    SELECT 
      p.proname,
      pg_get_function_arguments(p.oid) as args,
      pg_get_function_result(p.oid) as returns
    FROM pg_proc p
    WHERE p.proname = 'post_calculation_to_ghg_ledger'
  `);
  console.log('Function details:');
  for (const row of r.rows) {
    console.log(`Function: ${row.proname}`);
    console.log(`Arguments: ${row.args}`);
    console.log(`Returns: ${row.returns}`);
  }
  await pool.end();
}

main().catch(console.error);