const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL, 
  ssl: { rejectUnauthorized: false } 
});

async function checkOrgs() {
  try {
    const orgs = await pool.query(`
      SELECT * FROM organizations LIMIT 5
    `);
    console.log('ORGANIZATIONS (columns):', Object.keys(orgs.rows[0] || {}));
    orgs.rows.forEach(row => console.log('  ', row));

    // Check test org
    const testOrg = await pool.query(`
      SELECT * FROM organizations WHERE org_id = '00000000-0000-0000-0000-000000000001'
    `);
    console.log('\nTEST ORG:');
    console.log(testOrg.rows[0] || 'NOT FOUND');

    // Check users
    const users = await pool.query(`
      SELECT id, email, org_id, full_name
      FROM users 
      WHERE org_id = '00000000-0000-0000-0000-000000000001' OR email LIKE '%test%'
      ORDER BY email
    `);
    console.log('\nUSERS:');
    users.rows.forEach(row => console.log('  ', row));

  } catch (e) {
    console.error('Error:', e.message);
  } finally {
    pool.end();
  }
}

checkOrgs();