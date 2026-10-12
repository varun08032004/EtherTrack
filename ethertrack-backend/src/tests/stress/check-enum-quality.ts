import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  const result = await pool.query(`SELECT enumlabel FROM pg_enum WHERE enumtypid = (SELECT oid FROM pg_type WHERE typname = 'quality_rating')`);
  console.log('Valid quality ratings:', result.rows.map(r => r.enumlabel).join(', '));
  await pool.end();
}

main().catch(console.error).finally(() => process.exit(0));