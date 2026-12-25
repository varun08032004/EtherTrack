const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

(async () => {
  const client = await pool.connect();
  try {
    const orgId = '00000000-0000-0000-0000-000000000001';
    const year = 2024;
    
    // Check BRSR Section A - raw JSON
    const secA = await client.query(`SELECT entity, business, workforce, structure, grievance FROM brsr_section_a WHERE org_id = $1 AND year = $2`, [orgId, year]);
    console.log('=== BRSR Section A - entity ===');
    console.log(JSON.stringify(secA.rows[0]?.entity, null, 2));
    console.log('\n=== BRSR Section A - business ===');
    console.log(JSON.stringify(secA.rows[0]?.business, null, 2));
    console.log('\n=== BRSR Section A - workforce ===');
    console.log(JSON.stringify(secA.rows[0]?.workforce, null, 2));
    console.log('\n=== BRSR Section A - structure ===');
    console.log(JSON.stringify(secA.rows[0]?.structure, null, 2));
    console.log('\n=== BRSR Section A - grievance ===');
    console.log(JSON.stringify(secA.rows[0]?.grievance, null, 2));
    
  } finally { client.release(); await pool.end(); }
})();