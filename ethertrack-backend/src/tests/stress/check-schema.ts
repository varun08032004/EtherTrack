import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  const result = await pool.query(`
    SELECT column_name, data_type, is_nullable, column_default
    FROM information_schema.columns
    WHERE table_name = 'emission_factors'
    ORDER BY ordinal_position
  `);
  console.log('emission_factors columns:');
  result.rows.forEach(r => console.log(`  ${r.column_name}: ${r.data_type} ${r.is_nullable === 'YES' ? 'NULL' : 'NOT NULL'} ${r.column_default ? 'DEFAULT ' + r.column_default : ''}`));
  await pool.end();
}

main().catch(console.error).finally(() => process.exit(0));