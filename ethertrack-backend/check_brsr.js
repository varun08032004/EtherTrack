const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function checkTable() {
  const client = await pool.connect();
  try {
    const { rows } = await client.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'brsr_principles'");
    console.log(rows);
  } catch (e) {
    console.error(e.message);
  } finally {
    client.release();
    await pool.end();
  }
}
checkTable();