const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function check() {
  const client = await pool.connect();
  try {
    // Check organizations table structure
    const cols = await client.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'organizations'");
    console.log('Organizations columns:', cols.rows.map(r => r.column_name).join(', '));
    
    // Check organizations
    const orgs = await client.query("SELECT org_id, name FROM organizations LIMIT 5");
    console.log('Organizations:', JSON.stringify(orgs.rows, null, 2));
    
    // Check emission activities
    const acts = await client.query("SELECT COUNT(*) as count FROM emission_activities WHERE org_id = $1", ['00000000-0000-0000-0000-000000000001']);
    console.log('Emission activities count:', acts.rows[0].count);
    
    // Check BRSR data
    const brsr = await client.query("SELECT * FROM brsr_section_a WHERE org_id = $1 LIMIT 1", ['00000000-0000-0000-0000-000000000001']);
    console.log('BRSR Section A:', brsr.rows.length > 0 ? 'Exists' : 'Not found');
    
    // Check ghg_ledger
    const ledger = await client.query("SELECT COUNT(*) as count FROM ghg_ledger WHERE organization_id = $1", ['00000000-0000-0000-0000-000000000001']);
    console.log('GHG Ledger entries:', ledger.rows[0].count);
    
    // Check emission profiles
    const prof = await client.query("SELECT * FROM emission_profiles WHERE user_id = $1 LIMIT 1", ['c83408a5-926c-4c45-b9c8-48e1c35d3c20']);
    console.log('Emission profile:', prof.rows.length > 0 ? 'Exists' : 'Not found');
    
    // Check brsr_environmental
    const env = await client.query("SELECT * FROM brsr_environmental WHERE user_id = $1 LIMIT 1", ['c83408a5-926c-4c45-b9c8-48e1c35d3c20']);
    console.log('BRSR Environmental:', env.rows.length > 0 ? 'Exists' : 'Not found');
    
    // Check brsr_section_b
    const secb = await client.query("SELECT * FROM brsr_section_b WHERE org_id = $1 LIMIT 1", ['00000000-0000-0000-0000-000000000001']);
    console.log('BRSR Section B:', secb.rows.length > 0 ? 'Exists' : 'Not found');
    
    // Check brsr_principles
    const prin = await client.query("SELECT * FROM brsr_principles WHERE org_id = $1 LIMIT 1", ['00000000-0000-0000-0000-000000000001']);
    console.log('BRSR Principles:', prin.rows.length > 0 ? 'Exists' : 'Not found');
    
    // Check retirements
    const ret = await client.query("SELECT COUNT(*) as count FROM retirements WHERE retire_year = $1", [2024]);
    console.log('Retirements 2024:', ret.rows[0].count);
  } catch (e) {
    console.error('Error:', e.message);
  } finally {
    client.release();
    await pool.end();
  }
}
check();