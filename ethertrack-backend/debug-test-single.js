require('dotenv').config({ path: '.env' });
const admin = require('firebase-admin');
if (!admin.apps.length) {
  admin.initializeApp({
    credential: admin.credential.cert({
      projectId: process.env.FIREBASE_PROJECT_ID,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
      privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
    }),
  });
  console.log('✅ Firebase Admin SDK initialised');
}

const express = require('express');
const cookieParser = require('cookie-parser');
const authRoutes = require('./routes/auth');

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use('/api/auth', authRoutes);

const request = require('supertest');

async function test() {
  const email = 'test-single-' + Date.now() + '@test.example.com';
  const password = 'TestPassword123!';
  const fullName = 'Test User Single';
  
  console.log('Testing registration...');
  try {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ email, password, fullName });
    
    console.log('Status:', response.status);
    console.log('Body:', JSON.stringify(response.body, null, 2));
  } catch (e) {
    console.error('Error:', e.message);
    console.error('Stack:', e.stack);
  }
  
  // Test login with the created user
  console.log('\nTesting login...');
  try {
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email, password });
    
    console.log('Login Status:', loginRes.status);
    console.log('Login Body:', JSON.stringify(loginRes.body, null, 2));
  } catch (e) {
    console.error('Login Error:', e.message);
  }
  
  process.exit(0);
}

test();