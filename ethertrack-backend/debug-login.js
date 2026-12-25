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

const { safeQuery } = require('./db/pool');
const bcrypt = require('bcrypt');

const express = require('express');
const cookieParser = require('cookie-parser');
const authRoutes = require('./routes/auth');

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use('/api/auth', authRoutes);

const request = require('supertest');

async function test() {
  // Create user directly in DB
  const email = 'debug-login-' + Date.now() + '@test.example.com';
  const password = 'TestPassword123!';
  const fullName = 'Debug Login User';
  
  const passwordHash = await bcrypt.hash(password, 12);
  const otp = '123456';
  const otpHash = await bcrypt.hash(otp, 8);
  const otpExpires = new Date(Date.now() + 10 * 60 * 1000);
  
  const { rows } = await safeQuery(
    `INSERT INTO users
       (email, password_hash, full_name, email_otp, email_otp_expires, otp_attempts, email_verified, is_active)
     VALUES ($1,$2,$3,$4,$5,0,TRUE,TRUE)
     RETURNING id, email, full_name`,
    [email, passwordHash, fullName, otpHash, otpExpires]
  );
  
  const user = rows[0];
  console.log('Created user:', user);
  console.log('Password:', password);
  
  // Test login
  console.log('\nTesting login...');
  try {
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email, password });
    
    console.log('Login Status:', loginRes.status);
    console.log('Login Body:', JSON.stringify(loginRes.body, null, 2));
  } catch (e) {
    console.error('Login Error:', e.message);
    console.error('Stack:', e.stack);
  }
  
  process.exit(0);
}

test();