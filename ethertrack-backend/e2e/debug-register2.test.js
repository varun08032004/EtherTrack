// Debug registration test with more error detail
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

const request = require('supertest');
const express = require('express');
const cookieParser = require('cookie-parser');
const authRoutes = require('../routes/auth');
const { safeQuery } = require('../db/pool');

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use('/api/auth', authRoutes);

test('Debug registration with error detail', async () => {
  const email = 'test-debug-' + Date.now() + '@test.example.com';
  const password = 'TestPassword123!';
  const fullName = 'Test Debug User';
  
  console.log('Testing registration...');
  
  // First check if email already exists
  const existing = await safeQuery('SELECT id FROM users WHERE email=$1', [email]);
  console.log('Existing user check:', existing.rows);
  
  const response = await request(app)
    .post('/api/auth/register')
    .send({ email, password, fullName });
  
  console.log('Status:', response.status);
  console.log('Body:', JSON.stringify(response.body, null, 2));
  
  // Check if user was created
  const userCheck = await safeQuery('SELECT id, email, full_name, firebase_uid FROM users WHERE email=$1', [email]);
  console.log('User in DB after attempt:', userCheck.rows);
  
  expect(response.status).toBe(201);
});