const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function check() {
  const client = await pool.connect();
  try {
    console.log('=== unit_aliases table ===');
    const aliases = await client.query('SELECT * FROM unit_aliases LIMIT 20');
    console.log(aliases.rows);
    
    console.log('\n=== units table (volume) ===');
    const volUnits = await client.query(`
      SELECT unit_id, unit_code, name, base_unit_id, multiplier_to_base
      FROM units 
      WHERE unit_code IN ('L', 'kL', 'kl', 'mL', 'ml')
      ORDER BY unit_code
    `);
    console.log(volUnits.rows);
    
  } catch (e) {
    console.error('Error:', e.message);
  } finally {
    client.release();
    await pool.end();
  }
}
check();