import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  const r = await pool.query(`
    SELECT 
      p.parameter_name, 
      p.data_type, 
      p.parameter_mode, 
      p.ordinal_position
    FROM information_schema.parameters p
    WHERE p.specific_name = 'post_calculation_to_ghg_ledger'
    ORDER BY p.ordinal_position
  `);
  console.log('Function parameters:');
  for (const row of r.rows) {
    console.log(`  ${row.ordinal_position}: ${row.parameter_name} ${row.data_type} ${row.parameter_mode}`);
  }
  await pool.end();
}

main().catch(console.error);