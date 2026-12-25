require('dotenv').config({path:'.env'});

// Initialize Firebase Admin first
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

// Now require the auth route
const express = require('express');
const cookieParser = require('cookie-parser');
const authRoutes = require('./routes/auth');

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use('/api/auth', authRoutes);

const request = require('supertest');

async function test() {
  const email = 'test-' + Date.now() + '@test.example.com';
  const password = 'TestPassword123!';
  const fullName = 'Test User';
  
  try {
    const response = await request(app)
      .post('/api/auth/register')
      .send({ email, password, fullName });
    
    console.log('Status:', response.status);
    console.log('Body:', response.body);
  } catch (e) {
    console.error('Error:', e.message);
  }
}

test();