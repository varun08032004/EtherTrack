const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function check() {
  const client = await pool.connect();
  try {
    const orgId = '00000000-0000-0000-0000-000000000001';
    const year = 2024;

    // Exact query from routes/reports.js
    const secB = await client.query(
      `SELECT policy_matrix AS "policyMatrix", non_coverage AS "nonCoverage", governance
       FROM brsr_section_b WHERE org_id = $1 AND year = $2`,
      [orgId, year]
    );
    
    console.log('secB rows:', secB.rows.length);
    if (secB.rows.length > 0) {
      const row = secB.rows[0];
      console.log('row keys:', Object.keys(row));
      console.log('policyMatrix:', row.policyMatrix);
      console.log('nonCoverage:', row.nonCoverage);
      console.log('governance:', row.governance);
      
      if (row.policyMatrix) {
        console.log('policyMatrix keys:', Object.keys(row.policyMatrix));
        console.log('p1:', row.policyMatrix.p1);
      }
    }
    
    // Also check principles
    const principlesRows = await client.query(
      `SELECT principle_id, data FROM brsr_principles WHERE org_id = $1 AND year = $2`,
      [orgId, year]
    );
    
    console.log('\nPrinciples rows:', principlesRows.rows.length);
    principlesRows.rows.forEach(r => {
      const data = typeof r.data === 'string' ? JSON.parse(r.data) : r.data;
      console.log('  ', r.principle_id, 'keys:', Object.keys(data));
      if (r.principle_id === 'p1') {
        console.log('    p1 data:', data);
      }
    });
    
  } finally {
    client.release();
    await pool.end();
  }
}
check().catch(console.error);