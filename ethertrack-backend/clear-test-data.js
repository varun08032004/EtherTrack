const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL, 
  ssl: { rejectUnauthorized: false } 
});

async function clearTestData() {
  console.log('Clearing test data...');
  
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    
    // Disable triggers for cleanup
    await client.query('SET session_replication_role = replica');
    console.log('  ✓ Set session_replication_role = replica (disables triggers)');
    
    // Clear in order of dependencies
    await client.query('DELETE FROM ghg_ledger WHERE organization_id = $1', ['00000000-0000-0000-0000-000000000001']);
    console.log('  ✓ Cleared ghg_ledger');
    
    await client.query('DELETE FROM emission_calculations WHERE org_id = $1', ['00000000-0000-0000-0000-000000000001']);
    console.log('  ✓ Cleared emission_calculations');
    
    await client.query('DELETE FROM file_ingestion_row_results WHERE job_id LIKE $1', ['test-e2e-import-%']);
    console.log('  ✓ Cleared file_ingestion_row_results');
    
    await client.query('DELETE FROM file_ingestion_jobs WHERE organization_id = $1 AND file_name LIKE $2', ['00000000-0000-0000-0000-000000000001', 'test-emissions-%']);
    console.log('  ✓ Cleared file_ingestion_jobs');
    
    await client.query('DELETE FROM emission_activities WHERE org_id = $1', ['00000000-0000-0000-0000-000000000001']);
    console.log('  ✓ Cleared emission_activities');
    
    await client.query('COMMIT');
    console.log('\n✅ Test data cleared successfully');
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Error:', error.message);
  } finally {
    await client.query('SET session_replication_role = origin');
    console.log('  ✓ Restored session_replication_role = origin');
    client.release();
    await pool.end();
  }
}

clearTestData();