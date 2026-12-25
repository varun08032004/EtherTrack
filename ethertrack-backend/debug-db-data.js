const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function checkData() {
  const client = await pool.connect();
  try {
    const orgId = '00000000-0000-0000-0000-000000000001';
    const year = 2024;
    
    // Check Section A
    const secA = await client.query(`SELECT entity, business, workforce, structure, grievance FROM brsr_section_a WHERE org_id = $1 AND year = $2`, [orgId, year]);
    console.log('=== Section A ===');
    console.log('entity:', JSON.stringify(secA.rows[0]?.entity, null, 2));
    console.log('business:', JSON.stringify(secA.rows[0]?.business, null, 2));
    console.log('workforce:', JSON.stringify(secA.rows[0]?.workforce, null, 2));
    console.log('structure:', JSON.stringify(secA.rows[0]?.structure, null, 2));
    console.log('grievance:', JSON.stringify(secA.rows[0]?.grievance, null, 2));
    
    // Check Section B
    const secB = await client.query(`SELECT policy_matrix, non_coverage, governance FROM brsr_section_b WHERE org_id = $1 AND year = $2`, [orgId, year]);
    console.log('\n=== Section B ===');
    console.log('policy_matrix:', JSON.stringify(secB.rows[0]?.policy_matrix, null, 2));
    console.log('non_coverage:', JSON.stringify(secB.rows[0]?.non_coverage, null, 2));
    console.log('governance:', JSON.stringify(secB.rows[0]?.governance, null, 2));
    
    // Check Principles
    const prin = await client.query(`SELECT principle_id, data FROM brsr_principles WHERE org_id = $1 AND year = $2`, [orgId, year]);
    console.log('\n=== Principles ===');
    for (const row of prin.rows) {
      console.log(`\n${row.principle_id}:`, JSON.stringify(row.data, null, 2).substring(0, 1000));
    }
    
    // Check Environmental
    const env = await client.query(`SELECT energy, water, waste FROM brsr_environmental WHERE user_id = $1 AND year = $2`, ['c83408a5-926c-4c45-b9c8-48e1c35d3c20', year]);
    console.log('\n=== Environmental ===');
    console.log('energy:', JSON.stringify(env.rows[0]?.energy, null, 2));
    console.log('water:', JSON.stringify(env.rows[0]?.water, null, 2));
    console.log('waste:', JSON.stringify(env.rows[0]?.waste, null, 2));
    
  } finally { client.release(); await pool.end(); }
}

checkData().catch(console.error);