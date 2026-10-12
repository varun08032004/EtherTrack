const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function check() {
  const client = await pool.connect();
  try {
    const cols = await client.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'brsr_environmental'");
    console.log('brsr_environmental columns:', cols.rows.map(r => r.column_name).join(', '));
  } catch (e) {
    console.error('Error:', e.message);
  } finally {
    client.release();
    await pool.end();
  }
}
check();