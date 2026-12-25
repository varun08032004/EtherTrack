const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function check() {
  const client = await pool.connect();
  try {
    const orgId = '00000000-0000-0000-0000-000000000001';
    const userId = 'c83408a5-926c-4c45-b9c8-48e1c35d3c20';
    const year = 2024;
    
    // Check using user_id (what generate-reports uses)
    const em = await client.query('SELECT * FROM emission_activities WHERE user_id = $1 AND EXTRACT(YEAR FROM date) = $2', [userId, year]);
    console.log('Emission activities (user_id):', em.rows.length);
    em.rows.forEach(r => console.log('  ', r.activity_type, r.scope, r.co2e, r.quantity, r.unit));
    
    // Also check org_id
    const em2 = await client.query('SELECT * FROM emission_activities WHERE org_id = $1 AND EXTRACT(YEAR FROM date) = $2', [orgId, year]);
    console.log('Emission activities (org_id):', em2.rows.length);
    
    const ret = await client.query('SELECT * FROM retirements WHERE retired_by = $1 AND retire_year = $2', [userId, year]);
    console.log('Retirements:', ret.rows.length);
    ret.rows.forEach(r => console.log('  ', r.project_name, r.amount, r.standard));
    
  } finally {
    client.release();
    await pool.end();
  }
}
check().catch(console.error);