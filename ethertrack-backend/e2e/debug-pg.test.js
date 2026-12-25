// Raw pg test
require('dotenv').config({ path: '.env' });
process.env.NODE_ENV = 'test';

const { Client } = require('pg');

const client = new Client({
  connectionString: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
  ssl: false,
});

test('Raw pg Client test', async () => {
  await client.connect();
  console.log('Client connected');
  
  // Test simple query
  const result1 = await client.query('SELECT 1 as test');
  console.log('SELECT 1 result:', JSON.stringify(result1, null, 2));
  expect(result1.rows.length).toBe(1);
  
  // Test INSERT with RETURNING
  const email = 'test-client-' + Date.now() + '@test.example.com';
  const result2 = await client.query(
    `INSERT INTO users (email, password_hash, full_name, email_verified, is_active)
     VALUES ($1, $2, $3, TRUE, TRUE)
     RETURNING id, email`,
    [ 'test-client-' + Date.now() + '@test.example.com', 'hash', 'Test User' ]
  );
  console.log('INSERT RETURNING result:', JSON.stringify(result2, null, 2));
  expect(result2.rows.length).toBe(1);
  
  await client.end();
});