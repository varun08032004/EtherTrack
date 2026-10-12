const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function check() {
  const client = await pool.connect();
  try {
    console.log('=== Volume units in units table ===');
    const volUnits = await client.query(`
      SELECT unit_id, unit_code, name, base_unit_id, multiplier_to_base, offset_value
      FROM units 
      WHERE unit_code IN ('L', 'kL', 'mL', 'm3', 'gal', 'gal_us')
      ORDER BY unit_code
    `);
    console.log(volUnits.rows);
    
    console.log('\n=== All units with base_unit_id ===');
    const allBase = await client.query(`
      SELECT unit_code, base_unit_id, multiplier_to_base, offset_value
      FROM units 
      WHERE base_unit_id IS NOT NULL
      ORDER BY unit_code
    `);
    console.log(allBase.rows);
    
  } catch (e) {
    console.error('Error:', e.message);
  } finally {
    client.release();
    await pool.end();
  }
}
check();