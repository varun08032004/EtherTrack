const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function reseed() {
  const client = await pool.connect();
  const userId = 'c83408a5-926c-4c45-b9c8-48e1c35d3c20';
  
  try {
    // Delete existing emission activities for this user
    const delResult = await client.query('DELETE FROM emission_activities WHERE user_id = $1', [userId]);
    console.log(`Deleted ${delResult.rowCount} existing emission activities`);
    
    // Delete existing retirements for this user
    const delRet = await client.query('DELETE FROM retirements WHERE retired_by = $1', [userId]);
    console.log(`Deleted ${delRet.rowCount} existing retirements`);
    
    // Delete existing credits for this user (if table exists)
    try {
      const delCred = await client.query('DELETE FROM credits WHERE user_id = $1', [userId]);
      console.log(`Deleted ${delCred.rowCount} existing credits`);
    } catch (e) {
      console.log('Credits table not found, skipping...');
    }
    
    // Also delete BRSR Environmental to re-seed
    const delEnv = await client.query('DELETE FROM brsr_environmental WHERE user_id = $1', [userId]);
    console.log(`Deleted ${delEnv.rowCount} BRSR Environmental`);
    
    console.log('Cleanup complete');
    
  } catch (e) {
    console.error('Error:', e.message);
  } finally {
    client.release();
    await pool.end();
  }
}

reseed();