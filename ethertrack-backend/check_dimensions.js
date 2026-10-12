const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function check() {
  const client = await pool.connect();
  try {
    console.log('=== units with dimension values ===');
    const dims = await client.query(`
      SELECT DISTINCT dimension FROM units WHERE dimension IS NOT NULL LIMIT 20
    `);
    console.log(dims.rows);
    
    console.log('\n=== units with system values ===');
    const systems = await client.query(`
      SELECT DISTINCT system FROM units WHERE system IS NOT NULL LIMIT 20
    `);
    console.log(systems.rows);
    
  } catch (e) {
    console.error('Error:', e.message);
  } finally {
    client.release();
    await pool.end();
  }
}
check();