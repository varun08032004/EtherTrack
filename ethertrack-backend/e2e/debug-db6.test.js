// Debug with fresh connection and explicit transaction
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

test('Debug with fresh connection and explicit transaction', async () => {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    max: 1,
  });
  
  const client = await pool.connect();
  
  try {
    // Set search_path explicitly
    await client.query('SET search_path = public');
    const sp = await client.query('SHOW search_path');
    console.log('search_path after SET:', sp.rows);
    
    // Check if users table exists
    const tableCheck = await client.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = 'users'
      )
    `);
    console.log('Users table exists:', tableCheck.rows[0].exists);
    
    // Try to insert with explicit transaction
    await client.query('BEGIN');
    
    const email = 'test-tx-' + Date.now() + '@test.example.com';
    const insertResult = await client.query(
      `INSERT INTO public.users (email, password_hash, full_name, email_verified, is_active)
       VALUES ($1, $2, $3, TRUE, TRUE)
       RETURNING id`,
      [email, 'hash', 'Test User']
    );
    console.log('Insert in transaction:', insertResult);
    
    await client.query('COMMIT');
    console.log('Committed');
    
    // Check after commit
    const userCheck = await client.query('SELECT id, email FROM public.users WHERE email=$1', [email]);
    console.log('User check after commit:', userCheck.rows);
    
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('Error:', e.message);
    console.error('Code:', e.code);
    console.error('Detail:', e.detail);
    console.error('Constraint:', e.constraint);
    throw e;
  } finally {
    client.release();
    await pool.end();
  }
});