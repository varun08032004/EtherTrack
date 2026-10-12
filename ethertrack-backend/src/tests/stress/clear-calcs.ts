import 'dotenv/config';
import { pool, safeQuery } from '../../db/pool.js';

async function main() {
  await safeQuery("DELETE FROM emission_calculations WHERE idempotency_key LIKE '%debug-test%' OR idempotency_key LIKE '%benchmark-%' OR idempotency_key LIKE '%file-import-%'");
  console.log('Cleared test calculations');
  await pool.end();
}

main().catch(console.error);