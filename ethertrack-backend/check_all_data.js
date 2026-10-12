const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function check() {
  const client = await pool.connect();
  try {
    const userId = 'c83408a5-926c-4c45-b9c8-48e1c35d3c20';
    
    // Check BRSR tables use org_id
    const brsr = await client.query('SELECT * FROM brsr_section_a WHERE org_id = $1', ['00000000-0000-0000-0000-000000000001']);
    console.log('Org BRSR Section A:', brsr.rows.length > 0 ? 'Exists' : 'Not found');
    
    const env = await client.query('SELECT * FROM brsr_environmental WHERE user_id = $1', [userId]);
    console.log('User BRSR Environmental:', env.rows.length > 0 ? 'Exists' : 'Not found');
    
    // Check ghg_ledger for this user
    const ledger = await client.query('SELECT COUNT(*) as count FROM ghg_ledger WHERE posted_by = $1', [userId]);
    console.log('User GHG Ledger entries:', ledger.rows[0].count);
    
    // Check emission activities for user
    const acts = await client.query('SELECT COUNT(*) as count FROM emission_activities WHERE user_id = $1', [userId]);
    console.log('User emission activities:', acts.rows[0].count);
    
    // Check emission activities for org
    const actsOrg = await client.query('SELECT COUNT(*) as count FROM emission_activities WHERE org_id = $1', ['00000000-0000-0000-0000-000000000001']);
    console.log('Org emission activities:', actsOrg.rows[0].count);
    
    // Check if there's any data in brsr tables
    const secb = await client.query('SELECT * FROM brsr_section_b WHERE org_id = $1', ['00000000-0000-0000-0000-000000000001']);
    console.log('Org BRSR Section B:', secb.rows.length > 0 ? 'Exists' : 'Not found');
    
    const prin = await client.query('SELECT * FROM brsr_principles WHERE org_id = $1', ['00000000-0000-0000-0000-000000000001']);
    console.log('Org BRSR Principles:', prin.rows.length > 0 ? 'Exists' : 'Not found');
    
    // Check emission profiles
    const prof = await client.query('SELECT * FROM emission_profiles WHERE user_id = $1 LIMIT 1', [userId]);
    console.log('Emission profile:', prof.rows.length > 0 ? 'Exists' : 'Not found');
    
    // Check retirements
    const ret = await client.query('SELECT COUNT(*) as count FROM retirements WHERE retired_by = $1 AND retire_year = $1', [userId, 2024]);
    console.log('Retirements 2024:', ret.rows[0].count);
    
    // Check what org the user belongs to
    const user = await client.query('SELECT * FROM users WHERE id = $1', [userId]);
    console.log('User org_id:', user.rows[0]?.org_id);
    
  } catch (e) {
    console.error('Error:', e.message);
  } finally {
    client.release();
    await pool.end();
  }
}
check();