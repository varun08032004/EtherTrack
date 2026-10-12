import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  const result = await pool.query(`
    SELECT enumlabel FROM pg_enum 
    WHERE enumtypid = (SELECT oid FROM pg_type WHERE typname = 'unit_dimension')
    ORDER BY enumsortorder
  `);
  console.log('Valid unit_dimension values:');
  for (const row of result.rows) {
    console.log('  ' + row.enumlabel);
  }
  await pool.end();
}

main().catch(console.error);