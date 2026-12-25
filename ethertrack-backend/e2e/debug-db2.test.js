// Debug database insert with verification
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

const { safeQuery } = require('../db/pool');
const bcrypt = require('bcrypt');
const crypto = require('crypto');

test('Debug database insert with verification', async () => {
  const email = 'test-db2-' + Date.now() + '@test.example.com';
  const password = 'TestPassword123!';
  const fullName = 'Test DB User 2';
  
  const passwordHash = await bcrypt.hash(password, 12);
  const otp = '123456';
  const otpHash = await bcrypt.hash(otp, 8);
  const otpExpires = new Date(Date.now() + 10 * 60 * 1000);
  const firebaseUid = 'test-uid-' + Date.now();
  
  console.log('Attempting database insert...');
  
  try {
    const result = await safeQuery(
      `INSERT INTO users
         (email, password_hash, full_name, email_otp, email_otp_expires, otp_attempts, firebase_uid, provider, email_verified, is_active)
       VALUES ($1,$2,$3,$4,$5,0,$6,'email',TRUE,TRUE)
       RETURNING id, email, full_name`,
      [email, passwordHash, fullName, otpHash, otpExpires, firebaseUid]
    );
    
    console.log('Insert result:', JSON.stringify(result, null, 2));
    console.log('Rows:', result.rows);
    console.log('Row count:', result.rowCount);
    
    // Verify the user was created
    const userCheck = await safeQuery('SELECT id, email, full_name, firebase_uid FROM users WHERE email=$1', [email]);
    console.log('User verification:', userCheck.rows);
    
  } catch (e) {
    console.error('Database error:', e.message);
    console.error('Error code:', e.code);
    console.error('Error detail:', e.detail);
    console.error('Error constraint:', e.constraint);
    throw e;
  }
});