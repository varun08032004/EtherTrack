const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function main() {
  // Check kyc_submissions table constraints
  const constraints = await pool.query(`
    SELECT conname, contype, pg_get_constraintdef(oid) as definition
    FROM pg_constraint
    WHERE conrelid = 'kyc_submissions'::regclass
  `);
  console.log('kyc_submissions constraints:');
  console.log(constraints.rows);
  
  // Check users table constraints
  const userConstraints = await pool.query(`
    SELECT conname, contype, pg_get_constraintdef(oid) as definition
    FROM pg_constraint
    WHERE conrelid = 'users'::regclass
  `);
  console.log('\nusers constraints:');
  console.log(userConstraints.rows);
  
  pool.end();
}

main().catch(e => { console.error(e); pool.end(); });