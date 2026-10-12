import 'dotenv/config';
import { pool } from '../../db/pool.js';

async function main() {
  const result = await pool.query("SELECT * FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename");
  console.log('Tables:', result.rows.map(r => r.tablename).join(', '));
  
  // Check migration status
  const migrations = await pool.query("SELECT * FROM schema_migrations ORDER BY version");
  console.log('\nApplied migrations:', migrations.rows.length);
  if (migrations.rows.length > 0) {
    console.log('Last 10:', migrations.rows.slice(-10).map(r => r.version).join(', '));
  }
}

main().catch(console.error).finally(() => process.exit(0));