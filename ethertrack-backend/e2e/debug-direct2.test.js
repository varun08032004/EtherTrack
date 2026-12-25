// Direct pool test with explicit parameter types
require('dotenv').config({ path: '.env' });
process.env.NODE_ENV = 'test';

const { Pool } = require('pg');

const pool = new Pool({
  connectionString: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
  ssl: false,
  max: 5,
});

test('Direct pool test with explicit types', async () => {
  const text = `INSERT INTO users
     (email, password_hash, full_name, company_name, designation, is_company_account,
      email_otp, email_otp_expires, otp_attempts, firebase_uid, provider)
   VALUES ($1,$2,$3,$4,$5,$6,$7,$8,0,$9,'email')
   RETURNING id, email, full_name, role`;

  const params = [
    'test-direct-' + Date.now() + '@test.example.com',
    '$2b$12$4Tgv1AML0SkJ5sD2qsB3J.HPI9H4o5rVlOB4A3LEF1MHqpm0JeIdu',
    'Test User',
    null,
    null,
    false,
    '$2b$08$BmGGChDxgcHnpYzPPMkRC./4GfDl7Cy1inTXKb17N0bZCAaNHSSUS',
    new Date(Date.now() + 10 * 60 * 1000),
    0,
    'test-uid-' + Date.now(),
  ];

  console.log('Executing query with explicit types...');
  
  // Try with explicit parameter types
  const query = {
    text: `INSERT INTO users
       (email, password_hash, full_name, company_name, designation, is_company_account,
        email_otp, email_otp_expires, otp_attempts, firebase_uid, provider)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,0,$9,'email')
     RETURNING id, email, full_name, role`,
    values: params,
  };

  try {
    const result = await pool.query(query);
    console.log('Result:', JSON.stringify(result, null, 2));
    expect(result.rows.length).toBe(1);
  } catch (e) {
    console.error('Error:', e.message);
    console.error('Code:', e.code);
    console.error('Detail:', e.detail);
    console.error('Constraint:', e.constraint);
    throw e;
  }
});

afterAll(async () => {
  await pool.end();
});