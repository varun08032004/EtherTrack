const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function check() {
  const client = await pool.connect();
  try {
    const cols = await client.query("SELECT column_name, column_default, is_nullable FROM information_schema.columns WHERE table_name = 'brsr_environmental' ORDER BY ordinal_position");
    console.log('brsr_environmental columns:');
    cols.rows.forEach(r => console.log(`  ${r.column_name}: default=${r.column_default}, nullable=${r.is_nullable}`));
  } catch (e) {
    console.error('Error:', e.message);
  } finally {
    client.release();
    await pool.end();
  }
}
check();