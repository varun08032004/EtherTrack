// Debug database schema and triggers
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

test('Debug database schema and triggers', async () => {
  try {
    // Check users table columns
    const columns = await pool.query(`
      SELECT column_name, data_type, is_nullable, column_default
      FROM information_schema.columns
      WHERE table_name = 'users'
      ORDER BY ordinal_position
    `);
    console.log('Users table columns:', columns.rows);
    
    // Check triggers on users table
    const triggers = await pool.query(`
      SELECT trigger_name, event_manipulation, action_statement
      FROM information_schema.triggers
      WHERE event_object_table = 'users'
    `);
    console.log('Users table triggers:', triggers.rows);
    
    // Check for rules on users table
    const rules = await pool.query(`
      SELECT rule_name, event, action_statement
      FROM information_schema.rules
      WHERE event_object_table = 'users'
    `);
    console.log('Users table rules:', rules.rows);
    
    // Try a simple insert without RETURNING
    const email = 'test-simple-' + Date.now() + '@test.example.com';
    const result = await pool.query(
      `INSERT INTO users (email, password_hash, full_name, email_verified, is_active)
       VALUES ($1, $2, $3, TRUE, TRUE)`,
      [email, 'hash', 'Test User']
    );
    console.log('Simple insert result:', result);
    
    // Check if user was created
    const userCheck = await pool.query('SELECT id, email FROM users WHERE email=$1', [email]);
    console.log('User check after simple insert:', userCheck.rows);
    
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