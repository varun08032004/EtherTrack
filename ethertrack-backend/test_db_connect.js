const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 5000
});

async function test() {
  console.log('Testing database connection...');
  const client = await pool.connect();
  console.log('Connected to database');
  
  try {
    const result = await client.query('SELECT 1 as test');
    console.log('Query result:', result.rows);
  } catch (e) {
    console.error('Query error:', e.message);
  } finally {
    client.release();
    await pool.end();
  }
}

test().catch(console.error);