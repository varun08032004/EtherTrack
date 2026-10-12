import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  const result = await pool.query(`SELECT enumlabel FROM pg_enum WHERE enumtypid = (SELECT oid FROM pg_type WHERE typname = 'emission_factor_source')`);
  console.log('Valid sources:', result.rows.map(r => r.enumlabel).join(', '));
  await pool.end();
}

main().catch(console.error).finally(() => process.exit(0));