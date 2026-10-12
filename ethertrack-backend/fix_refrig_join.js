const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function main() {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Fix the activity_categories suggested_factor_id for REFRIGERANT_R410A
    // The factor_id for REFRIGERANT_R410A_IPCC_2006 is '8180d188-bd7c-4177-861d-6b11c468ecb1'
    const result = await client.query(`
      UPDATE activity_categories
      SET suggested_factor_id = '8180d188-bd7c-4177-861d-6b11c468ecb1'
      WHERE category_code = 'REFRIGERANT_R410A'
      RETURNING category_code, suggested_factor_id
    `);
    console.log('Updated activity_categories:', result.rows);
    
    await client.query('COMMIT');
    console.log('Migration applied successfully!');
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('Migration failed:', e);
  } finally {
    client.release();
    pool.end();
  }
}

main().catch(e => { console.error(e); pool.end(); });