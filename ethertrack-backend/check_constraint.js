const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function check() {
  const client = await pool.connect();
  try {
    // Check the constraint
    const constraints = await client.query(`
      SELECT conname, pg_get_constraintdef(oid) as definition
      FROM pg_constraint
      WHERE conrelid = 'brsr_principles'::regclass
    `);
    console.log('Constraints:', JSON.stringify(constraints.rows, null, 2));
    
    // Check existing data
    const existing = await client.query('SELECT principle_id FROM brsr_principles LIMIT 10');
    console.log('Existing principle_ids:', existing.rows);
  } catch (e) {
    console.error('Error:', e.message);
  } finally {
    client.release();
    await pool.end();
  }
}
check();