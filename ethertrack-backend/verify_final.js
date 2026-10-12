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
    const orgId = '00000000-0000-0000-0000-000000000001';
    
    console.log('=== VERIFICATION START ===');
    
    // Check BRSR Section A
    const secA = await client.query('SELECT * FROM brsr_section_a WHERE org_id = $1', [orgId]);
    console.log('Org BRSR Section A:', secA.rows.length > 0 ? 'Exists' : 'Not found');
    
    // Check BRSR Section B
    const secB = await client.query('SELECT * FROM brsr_section_b WHERE org_id = $1', [orgId]);
    console.log('Org BRSR Section B:', secB.rows.length > 0 ? 'Exists' : 'Not found');
    
    // Check BRSR Principles
    const prin = await client.query('SELECT principle_id FROM brsr_principles WHERE org_id = $1', [orgId]);
    console.log('Org BRSR Principles:', prin.rows.map(r => r.principle_id).join(', '));
    
    // Check BRSR Environmental
    const env = await client.query('SELECT * FROM brsr_environmental WHERE user_id = $1', ['c83408a5-926c-4c45-b9c8-48e1c35d3c20']);
    console.log('User BRSR Environmental:', env.rows.length > 0 ? 'Exists' : 'Not found');
    
    // Check emission activities for user
    const acts = await client.query('SELECT COUNT(*) as count FROM emission_activities WHERE user_id = $1', [userId]);
    console.log('User emission activities:', acts.rows[0].count);
    
    // Check emission activities for org
    const actsOrg = await client.query('SELECT COUNT(*) as count FROM emission_activities WHERE org_id = $1', [orgId]);
    console.log('Org emission activities:', actsOrg.rows[0].count);
    
    // Check ghg_ledger for user
    const ledger = await client.query('SELECT COUNT(*) as count FROM ghg_ledger WHERE posted_by = $1', [userId]);
    console.log('User GHG Ledger entries:', ledger.rows[0].count);
    
    // Check ghg_ledger for org
    const ledgerOrg = await client.query('SELECT COUNT(*) as count FROM ghg_ledger WHERE organization_id = $1', [orgId]);
    console.log('Org GHG Ledger entries:', ledgerOrg.rows[0].count);
    
    // Check emission activities for org with scope breakdown
    const actsByScope = await client.query('SELECT scope, COUNT(*) as count, SUM(co2e) as total_co2e FROM emission_activities WHERE org_id = $1 GROUP BY scope', [orgId]);
    console.log('Org emission activities by scope:', JSON.stringify(actsByScope.rows, null, 2));
    
    // Check user emission activities by scope
    const userActsByScope = await client.query('SELECT scope, COUNT(*) as count, SUM(co2e) as total_co2e FROM emission_activities WHERE user_id = $1 GROUP BY scope', [userId]);
    console.log('User emission activities by scope:', JSON.stringify(userActsByScope.rows, null, 2));
    
    // Check retirements
    const ret = await client.query('SELECT COUNT(*) as count FROM retirements WHERE retired_by = $1', [userId]);
    console.log('Retirements:', ret.rows[0].count);
    
    // Check credits
    const cred = await client.query('SELECT COUNT(*) as count FROM credits WHERE user_id = $1', [userId]);
    console.log('Credits:', cred.rows[0].count);
    
    // Check BRSR Principles
    const prin = await client.query('SELECT principle_id FROM brsr_principles WHERE org_id = $1', [orgId]);
    console.log('BRSR Principles:', prin.rows.map(r => r.principle_id).join(', '));
    
    // Check BRSR Section B
    const secB = await client.query('SELECT * FROM brsr_section_b WHERE org_id = $1', [orgId]);
    console.log('BRSR Section B exists:', secB.rows.length > 0);
    
    // Check BRSR Section A
    const secA = await client.query('SELECT * FROM brsr_section_a WHERE org_id = $1', [orgId]);
    console.log('BRSR Section A exists:', secA.rows.length > 0);
    
    // Check BRSR Environmental
    const env = await client.query('SELECT * FROM brsr_environmental WHERE user_id = $1', ['c83408a5-926c-4c45-b9c8-48e1c35d3c20']);
    console.log('BRSR Environmental exists:', env.rows.length > 0);
    
  } catch (e) {
    console.error('Error:', e.message);
  } finally {
    client.release();
    await pool.end();
  }
}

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
    const orgId = '00000000-0000-0000-0000-000000000001';
    
    // Check BRSR Section A
    const secA = await client.query('SELECT * FROM brsr_section_a WHERE org_id = $1', [orgId]);
    console.log('Org BRSR Section A:', secA.rows.length > 0 ? 'Exists' : 'Not found');
    
    // Check BRSR Section B
    const secB = await client.query('SELECT * FROM brsr_section_b WHERE org_id = $1', [orgId]);
    console.log('Org BRSR Section B:', secB.rows.length > 0 ? 'Exists' : 'Not found');
    
    // Check BRSR Principles
    const prin = await client.query('SELECT principle_id FROM brsr_principles WHERE org_id = $1', [orgId]);
    console.log('Org BRSR Principles:', prin.rows.map(r => r.principle_id).join(', '));
    
    // Check BRSR Environmental
    const env = await client.query('SELECT * FROM brsr_environmental WHERE user_id = $1', ['c83408a5-926c-4c45-b9c8-48e1c35d3c20']);
    console.log('User BRSR Environmental:', env.rows.length > 0 ? 'Exists' : 'Not found');
    
    // Check emission activities for user
    const acts = await client.query('SELECT COUNT(*) as count FROM emission_activities WHERE user_id = $1', [userId]);
    console.log('User emission activities:', acts.rows[0].count);
    
    // Check emission activities for org
    const actsOrg = await client.query('SELECT COUNT(*) as count FROM emission_activities WHERE org_id = $1', [orgId]);
    console.log('Org emission activities:', actsOrg.rows[0].count);
    
    // Check ghg_ledger for user
    const ledger = await client.query('SELECT COUNT(*) as count FROM ghg_ledger WHERE posted_by = $1', [userId]);
    console.log('User GHG Ledger entries:', ledger.rows[0].count);
    
    // Check ghg_ledger for org
    const ledgerOrg = await client.query('SELECT COUNT(*) as count FROM ghg_ledger WHERE organization_id = $1', [orgId]);
    console.log('Org GHG Ledger entries:', ledgerOrg.rows[0].count);
    
    // Check emission activities for org with scope breakdown
    const actsByScope = await client.query('SELECT scope, COUNT(*) as count, SUM(co2e) as total_co2e FROM emission_activities WHERE org_id = $1 GROUP BY scope', [orgId]);
    console.log('Org emission activities by scope:', JSON.stringify(actsByScope.rows, null, 2));
    
    // Check user emission activities by scope
    const userActsByScope = await client.query('SELECT scope, COUNT(*) as count, SUM(co2e) as total_co2e FROM emission_activities WHERE user_id = $1 GROUP BY scope', [userId]);
    console.log('User emission activities by scope:', JSON.stringify(userActsByScope.rows, null, 2));
    
    // Check retirements
    const ret = await client.query('SELECT COUNT(*) as count FROM retirements WHERE retired_by = $1', [userId]);
    console.log('Retirements:', ret.rows[0].count);
    
    // Check credits
    const cred = await client.query('SELECT COUNT(*) as count FROM credits WHERE user_id = $1', [userId]);
    console.log('Credits:', cred.rows[0].count);
    
    // Check BRSR Principles
    const prin = await client.query('SELECT principle_id FROM brsr_principles WHERE org_id = $1', [orgId]);
    console.log('BRSR Principles:', prin.rows.map(r => r.principle_id).join(', '));
    
    // Check BRSR Section B
    const secB = await client.query('SELECT * FROM brsr_section_b WHERE org_id = $1', [orgId]);
    console.log('BRSR Section B exists:', secB.rows.length > 0);
    
    // Check BRSR Section A
    const secA = await client.query('SELECT * FROM brsr_section_a WHERE org_id = $1', [orgId]);
    console.log('BRSR Section A exists:', secA.rows.length > 0);
    
    // Check BRSR Environmental
    const env = await client.query('SELECT * FROM brsr_environmental WHERE user_id = $1', ['c83408a5-926c-4c45-b9c8-48e1c35d3c20']);
    console.log('BRSR Environmental exists:', env.rows.length > 0);
    
  } catch (e) {
    console.error('Error:', e.message);
  } finally {
    client.release();
    await pool.end();
  }
}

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
    const orgId = '00000000-0000-0000-0000-000000000001';
    
    // Check BRSR Section A
    const secA = await client.query('SELECT * FROM brsr_section_a WHERE org_id = $1', [orgId]);
    console.log('Org BRSR Section A:', secA.rows.length > 0 ? 'Exists' : 'Not found');
    
    // Check BRSR Section B
    const secB = await client.query('SELECT * FROM brsr_section_b WHERE org_id = $1', [orgId]);
    console.log('Org BRSR Section B:', secB.rows.length > 0 ? 'Exists' : 'Not found');
    
    // Check BRSR Principles
    const prin = await client.query('SELECT principle_id FROM brsr_principles WHERE org_id = $1', [orgId]);
    console.log('Org BRSR Principles:', prin.rows.map(r => r.principle_id).join(', '));
    
    // Check BRSR Environmental
    const env = await client.query('SELECT * FROM brsr_environmental WHERE user_id = $1', ['c83408a5-926c-4c45-b9c8-48e1c35d3c20']);
    console.log('User BRSR Environmental:', env.rows.length > 0 ? 'Exists' : 'Not found');
    
    // Check emission activities for user
    const acts = await client.query('SELECT COUNT(*) as count FROM emission_activities WHERE user_id = $1', [userId]);
    console.log('User emission activities:', acts.rows[0].count);
    
    // Check emission activities for org
    const actsOrg = await client.query('SELECT COUNT(*) as count FROM emission_activities WHERE org_id = $1', [orgId]);
    console.log('Org emission activities:', actsOrg.rows[0].count);
    
    // Check ghg_ledger for user
    const ledger = await client.query('SELECT COUNT(*) as count FROM ghg_ledger WHERE posted_by = $1', [userId]);
    console.log('User GHG Ledger entries:', ledger.rows[0].count);
    
    // Check ghg_ledger for org
    const ledgerOrg = await client.query('SELECT COUNT(*) as count FROM ghg_ledger WHERE organization_id = $1', [orgId]);
    console.log('Org GHG Ledger entries:', ledgerOrg.rows[0].count);
    
    // Check emission activities for org with scope breakdown
    const actsByScope = await client.query('SELECT scope, COUNT(*) as count, SUM(co2e) as total_co2e FROM emission_activities WHERE org_id = $1 GROUP BY scope', [orgId]);
    console.log('Org emission activities by scope:', JSON.stringify(actsByScope.rows, null, 2));
    
    // Check user emission activities by scope
    const userActsByScope = await client.query('SELECT scope, COUNT(*) as count, SUM(co2e) as total_co2e FROM emission_activities WHERE user_id = $1 GROUP BY scope', [userId]);
    console.log('User emission activities by scope:', JSON.stringify(userActsByScope.rows, null, 2));
    
    // Check retirements
    const ret = await client.query('SELECT COUNT(*) as count FROM retirements WHERE retired_by = $1', [userId]);
    console.log('Retirements:', ret.rows[0].count);
    
    // Check credits
    const cred = await client.query('SELECT COUNT(*) as count FROM credits WHERE user_id = $1', [userId]);
    console.log('Credits:', cred.rows[0].count);
    
    // Check BRSR Principles
    const prin = await client.query('SELECT principle_id FROM brsr_principles WHERE org_id = $1', [orgId]);
    console.log('BRSR Principles:', prin.rows.map(r => r.principle_id).join(', '));
    
    // Check BRSR Section B
    const secB = await client.query('SELECT * FROM brsr_section_b WHERE org_id = $1', [orgId]);
    console.log('BRSR Section B exists:', secB.rows.length > 0);
    
    // Check BRSR Section A
    const secA = await client.query('SELECT * FROM brsr_section_a WHERE org_id = $1', [orgId]);
    console.log('BRSR Section A exists:', secA.rows.length > 0);
    
    // Check BRSR Environmental
    const env = await client.query('SELECT * FROM brsr_environmental WHERE user_id = $1', ['c83408a5-926c-4c45-b9c8-48e1c35d3c20']);
    console.log('BRSR Environmental exists:', env.rows.length > 0);
    
  } catch (e) {
    console.error('Error:', e.message);
  } finally {
    client.release();
    await pool.end();
  }
}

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
    const orgId = '00000000-0000-0000-0000-000000000001';
    
    // Check BRSR Section A
    const secA = await client.query('SELECT * FROM brsr_section_a WHERE org_id = $1', [orgId]);
    console.log('Org BRSR Section A:', secA.rows.length > 0 ? 'Exists' : 'Not found');
    
    // Check BRSR Section B
    const secB = await client.query('SELECT * FROM brsr_section_b WHERE org_id = $1', [orgId]);
    console.log('Org BRSR Section B:', secB.rows.length > 0 ? 'Exists' : 'Not found');
    
    // Check BRSR Principles
    const prin = await client.query('SELECT principle_id FROM brsr_principles WHERE org_id = $1', [orgId]);
    console.log('Org BRSR Principles:', prin.rows.map(r => r.principle_id).join(', '));
    
    // Check BRSR Environmental
    const env = await client.query('SELECT * FROM brsr_environmental WHERE user_id = $1', ['c83408a5-926c-4c45-b9c8-48e1c35d3c20']);
    console.log('User BRSR Environmental:', env.rows.length > 0 ? 'Exists' : 'Not found');
    
    // Check emission activities for user
    const acts = await client.query('SELECT COUNT(*) as count FROM emission_activities WHERE user_id = $1', [userId]);
    console.log('User emission activities:', acts.rows[0].count);
    
    // Check emission activities for org
    const actsOrg = await client.query('SELECT COUNT(*) as count FROM emission_activities WHERE org_id = $1', [orgId]);
    console.log('Org emission activities:', actsOrg.rows[0].count);
    
    // Check ghg_ledger for user
    const ledger = await client.query('SELECT COUNT(*) as count FROM ghg_ledger WHERE posted_by = $1', [userId]);
    console.log('User GHG Ledger entries:', ledger.rows[0].count);
    
    // Check ghg_ledger for org
    const ledgerOrg = await client.query('SELECT COUNT(*) as count FROM ghg_ledger WHERE organization_id = $1', [orgId]);
    console.log('Org GHG Ledger entries:', ledgerOrg.rows[0].count);
    
    // Check emission activities for org with scope breakdown
    const actsByScope = await client.query('SELECT scope, COUNT(*) as count, SUM(co2e) as total_co2e FROM emission_activities WHERE org_id = $1 GROUP BY scope', [orgId]);
    console.log('Org emission activities by scope:', JSON.stringify(actsByScope.rows, null, 2));
    
    // Check user emission activities by scope
    const userActsByScope = await client.query('SELECT scope, COUNT(*) as count, SUM(co2e) as total_co2e FROM emission_activities WHERE user_id = $1 GROUP BY scope', [userId]);
    console.log('User emission activities by scope:', JSON.stringify(userActsByScope.rows, null, 2));
    
    // Check retirements
    const ret = await client.query('SELECT COUNT(*) as count FROM retirements WHERE retired_by = $1', [userId]);
    console.log('Retirements:', ret.rows[0].count);
    
    // Check credits
    const cred = await client.query('SELECT COUNT(*) as count FROM credits WHERE user_id = $1', [userId]);
    console.log('Credits:', cred.rows[0].count);
    
    // Check BRSR Principles
    const prin = await client.query('SELECT principle_id FROM brsr_principles WHERE org_id = $1', [orgId]);
    console.log('BRSR Principles:', prin.rows.map(r => r.principle_id).join(', '));
    
    // Check BRSR Section B
    const secB = await client.query('SELECT * FROM brsr_section_b WHERE org_id = $1', [orgId]);
    console.log('BRSR Section B exists:', secB.rows.length > 0);
    
    // Check BRSR Section A
    const secA = await client.query('SELECT * FROM brsr_section_a WHERE org_id = $1', [orgId]);
    console.log('BRSR Section A exists:', secA.rows.length > 0);
    
    // Check BRSR Environmental
    const env = await client.query('SELECT * FROM brsr_environmental WHERE user_id = $1', ['c83408a5-926c-4c45-b9c8-48e1c35d3c20']);
    console.log('BRSR Environmental exists:', env.rows.length > 0);
    
  } catch (e) {
    console.error('Error:', e.message);
  } finally {
    client.release();
    await pool.end();
  }
}
check();