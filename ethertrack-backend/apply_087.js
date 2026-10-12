const { Pool } = require('pg');
require('dotenv').config();
const fs = require('fs');
const path = require('path');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function applyMigration() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    
    const content = fs.readFileSync(path.join(__dirname, 'db/migrations/087_add_missing_volume_units_and_case_insensitive.sql'), 'utf8');
    await client.query(content);
    console.log('Migration applied!');
    
    const checksum = require('crypto').createHash('sha256').update(content).digest('hex').substring(0, 16);
    await client.query(
      'INSERT INTO schema_migrations (version, name, checksum) VALUES ($1, $2, $3) ON CONFLICT (version) DO UPDATE SET name = EXCLUDED.name, checksum = EXCLUDED.checksum, applied_at = NOW()',
      ['087', 'add_missing_volume_units_and_case_insensitive', checksum]
    );
    await client.query('COMMIT');
    console.log('✅ Migration 087 applied successfully');
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('❌ Failed:', e.message);
    console.error(e.stack);
  } finally {
    client.release();
    await pool.end();
  }
}
applyMigration();