const { Pool } = require('pg');
require('dotenv').config({ path: '.env' });

const TEST_DB_URL = process.env.DATABASE_URL;
const isLocal = process.env.NODE_ENV === 'development' || 
                process.env.DATABASE_URL?.includes('localhost') || 
                process.env.DATABASE_URL?.includes('127.0.0.1');

const pool = new Pool({
  connectionString: TEST_DB_URL,
  ssl: isLocal ? false : { rejectUnauthorized: false },
  max: 5,
});

async function test() {
  const client = await pool.connect();
  try {
    // Check if kyc_submissions table exists
    const result = await pool.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_name = 'kyc_submissions'
    `);
    console.log('kyc_submissions table exists:', result.rows.length > 0);
    
    if (result.rows.length > 0) {
      // Check table structure
      const columns = await pool.query(`
        SELECT column_name, data_type 
        FROM information_schema.columns 
        WHERE table_name = 'kyc_submissions'
        ORDER BY ordinal_position
      `);
      console.log('kyc_submissions columns:', columns.rows);
    }
  } catch (e) {
    console.error('ERROR:', e.message);
    console.error(e.stack);
  } finally {
    await pool.end();
  }
}

test();