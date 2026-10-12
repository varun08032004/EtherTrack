const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function check() {
  const client = await pool.connect();
  try {
    const users = await client.query('SELECT id, email, company_name, org_id, full_name FROM users LIMIT 10');
    console.log('Users:', JSON.stringify(users.rows, null, 2));
    
    const userId = 'c83408a5-926c-4c45-b9c8-48e1c35d3c20';
    
    const acts = await client.query('SELECT COUNT(*) as count FROM emission_activities WHERE user_id = $1', [userId]);
    console.log('User emission activities:', acts.rows[0].count);
    
    const brsr = await client.query('SELECT * FROM brsr_section_a WHERE user_id = $1', [userId]);
    console.log('User BRSR Section A:', brsr.rows.length > 0 ? 'Exists' : 'Not found');
    
    const env = await client.query('SELECT * FROM brsr_environmental WHERE user_id = $1', [userId]);
    console.log('User BRSR Environmental:', env.rows.length > 0 ? 'Exists' : 'Not found');
    
    const ledger = await client.query('SELECT COUNT(*) as count FROM ghg_ledger WHERE posted_by = $1', [userId]);
    console.log('User GHG Ledger entries:', ledger.rows[0].count);
  } catch (e) {
    console.error('Error:', e.message);
  } finally {
    client.release();
    await pool.end();
  }
}
check();