const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function check() {
  const client = await pool.connect();
  try {
    const orgId = '00000000-0000-0000-0000-000000000001';
    const year = 2024;
    
    // Check brsr_section_b columns
    const cols = await client.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'brsr_section_b'");
    console.log('brsr_section_b columns:', cols.rows.map(r => r.column_name));
    
    const secB = await client.query('SELECT * FROM brsr_section_b WHERE org_id = $1 AND year = $2', [orgId, year]);
    console.log('Section B rows:', secB.rows.length);
    if (secB.rows.length > 0) {
      const row = secB.rows[0];
      console.log('row keys:', Object.keys(row));
      console.log('policyMatrix:', row.policyMatrix);
      console.log('nonCoverage:', row.nonCoverage);
      console.log('governance:', row.governance);
    }
  } finally {
    client.release();
    await pool.end();
  }
}
check().catch(console.error);