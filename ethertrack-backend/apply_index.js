const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function main() {
  const client = await pool.connect();
  
  try {
    // Add index to optimize ghg_audit_log trigger query
    await client.query(`
      CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_ghg_audit_log_scope_created_at
      ON ghg_audit_log (scope_id, created_at DESC)
    `);
    console.log('Index created successfully!');
    console.log('Migration applied successfully!');
  } catch (e) {
    console.error('Migration failed:', e);
  } finally {
    client.release();
    pool.end();
  }
}

main().catch(e => { console.error(e); pool.end(); });