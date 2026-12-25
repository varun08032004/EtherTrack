const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function check() {
  const client = await pool.connect();
  try {
    const orgId = '00000000-0000-0000-0000-000000000001';
    const userId = 'c83408a5-926c-4c45-b9c8-48e1c35d3c20';
    const year = 2024;
    
    // Check brsr_section_a
    const secA = await client.query('SELECT * FROM brsr_section_a WHERE org_id = $1 AND year = $2', [orgId, year]);
    console.log('Section A rows:', secA.rows.length);
    if (secA.rows.length > 0) {
      const row = secA.rows[0];
      console.log('entity:', typeof row.entity === 'string' ? JSON.parse(row.entity) : row.entity);
      console.log('business:', typeof row.business === 'string' ? JSON.parse(row.business) : row.business);
      console.log('workforce:', typeof row.workforce === 'string' ? JSON.parse(row.workforce) : row.workforce);
      console.log('structure:', typeof row.structure === 'string' ? JSON.parse(row.structure) : row.structure);
      console.log('grievance:', typeof row.grievance === 'string' ? JSON.parse(row.grievance) : row.grievance);
    }
    
    // Check brsr_section_b
    const secB = await client.query('SELECT * FROM brsr_section_b WHERE org_id = $1 AND year = $2', [orgId, year]);
    console.log('Section B rows:', secB.rows.length);
    if (secB.rows.length > 0) {
      const row = secB.rows[0];
      const pm = typeof row.policyMatrix === 'string' ? JSON.parse(row.policyMatrix) : row.policyMatrix;
      const nc = typeof row.nonCoverage === 'string' ? JSON.parse(row.nonCoverage) : row.nonCoverage;
      const gov = typeof row.governance === 'string' ? JSON.parse(row.governance) : row.governance;
      console.log('policy_matrix keys:', Object.keys(pm));
      console.log('non_coverage:', nc);
      console.log('governance:', gov);
    }
    
    // Check brsr_principles
    const principles = await client.query('SELECT * FROM brsr_principles WHERE org_id = $1 AND year = $2', [orgId, year]);
    console.log('Principles rows:', principles.rows.length);
    principles.rows.forEach(r => {
      const data = typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
      console.log('  ', r.principle_id, 'keys:', Object.keys(data));
    });
    
    // Check brsr_environmental
    const env = await client.query('SELECT * FROM brsr_environmental WHERE user_id = $1 AND year = $2', [userId, year]);
    console.log('Environmental rows:', env.rows.length);
    
    // Check emission_activities
    const em = await client.query('SELECT * FROM emission_activities WHERE org_id = $1 AND EXTRACT(YEAR FROM date) = $2', [orgId, year]);
    console.log('Emission activities rows:', em.rows.length);
    em.rows.forEach(r => console.log('  ', r.activity_type, r.scope, r.co2e, r.quantity, r.unit));
    
    // Check retirements
    const ret = await client.query('SELECT * FROM retirements WHERE retire_year = $1', [year]);
    console.log('Retirements rows:', ret.rows.length);
    ret.rows.forEach(r => console.log('  ', r.project_name, r.amount, r.standard));
    
  } finally {
    client.release();
    await pool.end();
  }
}
check().catch(console.error);