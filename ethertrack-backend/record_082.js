const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function recordMigration() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const content = fs.readFileSync(path.join(__dirname, 'db/migrations/082_brsr_metric_registry.sql'), 'utf8');
    const checksum = require('crypto').createHash('sha256').update(content).digest('hex').substring(0, 16);
    await client.query(
      'INSERT INTO schema_migrations (version, name, checksum) VALUES ($1, $2, $3) ON CONFLICT (version) DO UPDATE SET name = EXCLUDED.name, checksum = EXCLUDED.checksum, applied_at = NOW()',
      ['082', 'brsr_metric_registry', checksum]
    );
    await client.query('COMMIT');
    console.log('✅ Migration 082 recorded');
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('❌ Failed:', e.message);
  } finally {
    client.release();
    await pool.end();
  }
}

const fs = require('fs');
const path = require('path');
recordMigration();