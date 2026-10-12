import 'dotenv/config';
import { safeQuery, pool } from '../../../db/pool.js';

async function main() {
  // Check applied migrations
  const r = await safeQuery(`
    SELECT * FROM pg_catalog.pg_tables 
    WHERE schemaname = 'public' 
    AND tablename LIKE '%migration%'
  `);
  console.log('Migration tables:', r.rows);
  
  // Check if our new indexes exist
  const r2 = await safeQuery(`
    SELECT indexname, indexdef 
    FROM pg_indexes 
    WHERE tablename IN ('emission_factors', 'activity_categories', 'emission_factor_versions')
    AND indexname LIKE '%resolution%'
  `);
  console.log('\nResolution indexes:', r2.rows);
  
  // Check cache tables
  const r3 = await safeQuery(`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename LIKE '%cache%'
  `);
  console.log('\nCache tables:', r3.rows);
  
  await pool.end();
  process.exit(0);
}

main().catch(console.error);