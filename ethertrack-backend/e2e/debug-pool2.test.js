// Pool query test (not client)
require('dotenv').config({ path: '.env' });
process.env.NODE_ENV = 'test';

const { Pool } = require('pg');

const pool = new Pool({
  connectionString: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
  ssl: false,
  max: 5,
});

test('Pool query test', async () => {
  // Test simple query
  const result = await pool.query('SELECT 1 as test');
  console.log('SELECT 1 result:', JSON.stringify(result, null, 2));
  expect(result.rows.length).toBe(1);
  expect(result.rows[0].test).toBe(1);
  
  // Check current database
  const dbResult = await pool.query('SELECT current_database()');
  console.log('Current database:', JSON.stringify(dbResult.rows));
  
  // Check current user
  const userResult = await pool.query('SELECT current_user, session_user');
  console.log('Current user:', JSON.stringify(userResult.rows));
});

test('Simple INSERT with RETURNING', async () => {
  const email = 'test-simple-' + Date.now() + '@test.example.com';
  const result = await pool.query(
    `INSERT INTO users (email, password_hash, full_name, email_verified, is_active)
     VALUES ($1, $2, $3, TRUE, TRUE)
     RETURNING id, email`,
    [ 'test-simple-' + Date.now() + '@test.example.com', 'hash', 'Test User' ]
  );
  console.log('INSERT RETURNING result:', JSON.stringify(result, null, 2));
  expect(result.rows.length).toBe(1);
});

afterAll(async () => {
  await pool.end();
});