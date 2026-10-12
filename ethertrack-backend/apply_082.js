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
    const content = fs.readFileSync(path.join(__dirname, 'db/migrations/082_brsr_metric_registry.sql'), 'utf8');
    await client.query(content);
    console.log('Migration applied!');
    await client.query('COMMIT');
    console.log('✅ Migration 082 applied successfully');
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