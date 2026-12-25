const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function check() {
  const client = await pool.connect();
  try {
    const org = await client.query('SELECT org_id, name FROM organizations WHERE org_id = $1', ['00000000-0000-0000-0000-000000000001']);
    console.log('Test org:', org.rows[0]);
  } finally {
    client.release();
    await pool.end();
  }
}
check().catch(console.error);