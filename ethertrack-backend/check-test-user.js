const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function check() {
  const client = await pool.connect();
  try {
    const user = await client.query('SELECT id, org_id, company_name FROM users WHERE id = $1', ['c83408a5-926c-4c45-b9c8-48e1c35d3c20']);
    console.log('Test user:', user.rows[0]);
  } finally {
    client.release();
    await pool.end();
  }
}
check().catch(console.error);