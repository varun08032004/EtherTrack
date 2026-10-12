const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function check() {
  const client = await pool.connect();
  try {
    // Check facilities metadata column
    console.log('=== facilities columns ===');
    const facCols = await client.query(`
      SELECT column_name FROM information_schema.columns 
      WHERE table_name = 'facilities' 
      ORDER BY ordinal_position
    `);
    console.log(facCols.rows.map(r => r.column_name).join(', '));
    
    // Check business_units columns
    console.log('\n=== business_units columns ===');
    const buCols = await client.query(`
      SELECT column_name FROM information_schema.columns 
      WHERE table_name = 'business_units' 
      ORDER BY ordinal_position
    `);
    console.log(buCols.rows.map(r => r.column_name).join(', '));
    
  } catch (e) {
    console.error('Error:', e.message);
  } finally {
    client.release();
    await pool.end();
  }
}
check();