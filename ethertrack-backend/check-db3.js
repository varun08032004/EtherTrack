const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function check() {
  const client = await pool.connect();
  try {
    const userId = 'c83408a5-926c-4c45-b9c8-48e1c35d3c20';
    
    // Check emission_profiles
    const prof = await client.query('SELECT * FROM emission_profiles WHERE user_id = $1', [userId]);
    console.log('emission_profiles rows:', prof.rows.length);
    if (prof.rows.length > 0) {
      console.log('Profile:', prof.rows[0]);
    }
    
    // Check users table for the test user
    const user = await client.query('SELECT * FROM users WHERE id = $1', [userId]);
    console.log('User rows:', user.rows.length);
    if (user.rows.length > 0) {
      console.log('User:', user.rows[0]);
    }
    
  } finally {
    client.release();
    await pool.end();
  }
}
check().catch(console.error);