// Debug registration test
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

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use('/api/auth', authRoutes);

test('Debug registration', async () => {
  const email = 'test-debug-' + Date.now() + '@test.example.com';
  const password = 'TestPassword123!';
  const fullName = 'Test Debug User';
  
  console.log('Testing registration...');
  const response = await request(app)
    .post('/api/auth/register')
    .send({ email, password, fullName });
  
  console.log('Status:', response.status);
  console.log('Body:', JSON.stringify(response.body, null, 2));
  
  expect(response.status).toBe(201);
});