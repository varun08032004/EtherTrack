// Debug with simplest possible queries
jest.mock('firebase-admin', () => {
  const mockAuth = {
    createUser: jest.fn().mockResolvedValue({ uid: 'test-uid-' + Date.now() }),
    updateUser: jest.fn().mockResolvedValue({}),
    verifyIdToken: jest.fn().mockResolvedValue({ 
      uid: 'test-uid', 
      email: 'test@test.example.com', 
      email_verified: true,
      firebase: { sign_in_provider: 'password' }
    }),
  };
  
  return {
    initializeApp: jest.fn(),
    apps: [],
    auth: () => mockAuth,
    credential: {
      cert: jest.fn(),
      applicationDefault: jest.fn(),
    },
  };
});

require('dotenv').config({ path: '.env' });
process.env.NODE_ENV = 'test';

const { Pool } = require('pg');

test('Simplest possible queries', async () => {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    max: 1,
  });
  
  const client = await pool.connect();
  
  try {
    // Test 1: Simple SELECT 1
    console.log('Test 1: SELECT 1');
    const r1 = await client.query('SELECT 1 as test');
    console.log('Result:', r1);
    
    // Test 2: SELECT current_database()
    console.log('Test 2: current_database()');
    const r2 = await client.query('SELECT current_database()');
    console.log('Result:', r2);
    
    // Test 3: SELECT current_user
    console.log('Test 3: current_user');
    const r3 = await client.query('SELECT current_user');
    console.log('Result:', r3);
    
    // Test 4: SELECT version()
    console.log('Test 4: version()');
    const r4 = await client.query('SELECT version()');
    console.log('Result:', r4);
    
    // Test 5: Check if we can see any tables
    console.log('Test 5: pg_tables');
    const r5 = await client.query("SELECT schemaname, tablename FROM pg_tables WHERE schemaname = 'public' LIMIT 5");
    console.log('Result:', r5);
    
    // Test 6: Try to create a temp table
    console.log('Test 6: Create temp table');
    await client.query('CREATE TEMP TABLE test_temp (id int)');
    const r6 = await client.query('INSERT INTO test_temp VALUES (1) RETURNING *');
    console.log('Result:', r6);
    const r7 = await client.query('SELECT * FROM test_temp');
    console.log('Select from temp:', r7);
    
  } catch (e) {
    console.error('Error:', e.message);
    console.error('Code:', e.code);
    console.error('Detail:', e.detail);
    console.error('Constraint:', e.constraint);
    console.error('Stack:', e.stack);
    throw e;
  } finally {
    client.release();
    await pool.end();
  }
});