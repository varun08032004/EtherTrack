const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

(async () => {
  const client = await pool.connect();
  try {
    const orgId = '00000000-0000-0000-0000-000000000001';
    const userId = 'c83408a5-926c-4c45-b9c8-48e1c35d3c20';
    const year = 2024;
    
    // Check BRSR Section A
    const secA = await client.query(`SELECT * FROM brsr_section_a WHERE org_id = $1 AND year = $2`, [orgId, year]);
    console.log('=== BRSR Section A ===');
    console.log(JSON.stringify(secA.rows[0], null, 2));
    
    // Check BRSR Section B
    const secB = await client.query(`SELECT * FROM brsr_section_b WHERE org_id = $1 AND year = $2`, [orgId, year]);
    console.log('\n=== BRSR Section B ===');
    console.log(JSON.stringify(secB.rows[0], null, 2));
    
    // Check BRSR Principles
    const prin = await client.query(`SELECT principle_id, data FROM brsr_principles WHERE org_id = $1 AND year = $2`, [orgId, year]);
    console.log('\n=== BRSR Principles ===');
    for (const row of prin.rows) {
      console.log(`  ${row.principle_id}: ${JSON.stringify(row.data).substring(0, 200)}`);
    }
    
    // Check BRSR Environmental
    const env = await client.query(`SELECT * FROM brsr_environmental WHERE user_id = $1 AND year = $2`, [userId, year]);
    console.log('\n=== BRSR Environmental ===');
    console.log(JSON.stringify(env.rows[0], null, 2));
    
    // Check emission_profiles
    const profile = await client.query(`SELECT * FROM emission_profiles WHERE user_id = $1`, [userId]);
    console.log('\n=== Emission Profile ===');
    console.log(JSON.stringify(profile.rows[0], null, 2));
    
  } finally { client.release(); await pool.end(); }
})();