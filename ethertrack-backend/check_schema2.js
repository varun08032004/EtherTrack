const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function check() {
  const client = await pool.connect();
  try {
    // Check business_units columns
    console.log('=== business_units columns ===');
    const buCols = await client.query(`
      SELECT column_name FROM information_schema.columns 
      WHERE table_name = 'business_units' 
      ORDER BY ordinal_position
    `);
    console.log(buCols.rows.map(r => r.column_name).join(', '));
    
    // Check units table
    console.log('\n=== units table columns ===');
    const uCols = await client.query(`
      SELECT column_name FROM information_schema.columns 
      WHERE table_name = 'units' 
      ORDER BY ordinal_position
    `);
    console.log(uCols.rows.map(r => r.column_name).join(', '));
    
    // Check units sample
    console.log('\n=== units sample ===');
    const uData = await client.query('SELECT unit_id, unit_code, base_unit_id, multiplier_to_base, offset_value FROM units LIMIT 10');
    console.log(uData.rows);
    
    // Check business_units sample
    console.log('\n=== business_units sample ===');
    const buData = await client.query('SELECT * FROM business_units LIMIT 3');
    console.log(buData.rows);
    
    // Check consolidation_approaches
    console.log('\n=== consolidation_approaches ===');
    const ca = await client.query('SELECT * FROM consolidation_approaches');
    console.log(ca.rows);
    
    // Check organizations with consolidation_approach_id
    console.log('\n=== organizations with consolidation ===');
    const orgData = await client.query('SELECT org_id, name, consolidation_approach_id FROM organizations');
    console.log(orgData.rows);
    
  } catch (e) {
    console.error('Error:', e.message);
    console.error(e.stack);
  } finally {
    client.release();
    await pool.end();
  }
}
check();