// Debug database schema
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

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  max: 5,
});

test('Debug database schema', async () => {
  try {
    // Check current search_path
    const searchPath = await pool.query('SHOW search_path');
    console.log('Current search_path:', searchPath.rows);
    
    // Check all schemas
    const schemas = await pool.query(`
      SELECT schema_name FROM information_schema.schemata
    `);
    console.log('All schemas:', schemas.rows);
    
    // Check tables in public schema
    const tables = await pool.query(`
      SELECT table_name FROM information_schema.tables
      WHERE table_schema = 'public'
    `);
    console.log('Tables in public schema:', tables.rows);
    
    // Check tables in all schemas
    const allTables = await pool.query(`
      SELECT table_schema, table_name FROM information_schema.tables
      WHERE table_type = 'BASE TABLE'
    `);
    console.log('All tables:', allTables.rows);
    
    // Try to query users table directly
    const userCount = await pool.query('SELECT count(*) FROM users');
    console.log('Users table count:', userCount.rows);
    
    // Try to insert with explicit schema
    const email = 'test-schema-' + Date.now() + '@test.example.com';
    const result = await pool.query(
      `INSERT INTO public.users (email, password_hash, full_name, email_verified, is_active)
       VALUES ($1, $2, $3, TRUE, TRUE)
       RETURNING id`,
      [email, 'hash', 'Test User']
    );
    console.log('Insert with explicit schema:', result);
    
    // Check if user was created
    const userCheck = await pool.query('SELECT id, email FROM public.users WHERE email=$1', [email]);
    console.log('User check:', userCheck.rows);
    
  } catch (e) {
    console.error('Error:', e.message);
    console.error('Code:', e.code);
    console.error('Detail:', e.detail);
    console.error('Constraint:', e.constraint);
    throw e;
  } finally {
    await pool.end();
  }
});