import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  const result = await pool.query(`
    SELECT enumlabel FROM pg_enum 
    WHERE enumtypid = (SELECT oid FROM pg_type WHERE typname = 'emission_factor_source')
    ORDER BY enumsortorder
  `);
  console.log('Valid emission_factor_source values:');
  for (const row of result.rows) {
    console.log('  ' + row.enumlabel);
  }
  await pool.end();
}

main().catch(console.error);