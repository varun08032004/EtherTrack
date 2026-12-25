require('dotenv').config({ path: '.env' });
process.env.NODE_ENV = 'test';
process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 're_test_key';
process.env.UNSUBSCRIBE_SECRET = process.env.UNSUBSCRIBE_SECRET || 'test-unsubscribe-secret';

const request = require('supertest');
const express = require('express');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const bcrypt = require('bcrypt');

const authRoutes = require('./routes/auth');
const portfolioRoutes = require('./routes/portfolio');
const kycRoutes = require('./routes/kyc');
const { safeQuery, withTransaction, pool } = require('./db/pool');
const { createTestUser, createKYCSubmission, approveKYC, createTestCreditProject, cleanupTestData, verifyConnection } = require('./e2e-setup');

let app;
let testUsers = [];
let adminUser = null;

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use((req, res, next) => {
    console.log('[APP] Request:', req.method, req.path);
    next();
  });
  app.use('/api/auth', authRoutes);
  app.use('/api/kyc', kycRoutes);
  app.use('/api/portfolio', portfolioRoutes);
  return app;
}

function login(app, email, password) {
  return request(app)
    .post('/api/auth/login')
    .send({ email, password });
}

async function main() {
  app = createTestApp();
  await verifyConnection();
  adminUser = await createTestUser({ role: 'admin' });
  
  // Create a user with KYC already approved
  const user = await createTestUser({});
  testUsers.push(user);
  
  const submission = await createKYCSubmission(user.id, { idType: 'pan' });
  await approveKYC(user.id, submission.id, { adminId: adminUser.id });
  
  const loginRes = await login(app, user.email, user.password);
  const cookies = loginRes.headers['set-cookie'];
  
  console.log('[TEST] User logged in, cookies received');
  console.log('[TEST] User KYC status:', user.kyc_status);
  
  const response = await request(app)
    .post('/api/portfolio/submit-credit')
    .set('Cookie', cookies)
    .send({
      projectName: `Test Solar Project ${Date.now()}`,
      projectLocation: 'Rajasthan, India',
      country: 'India',
      standard: 'VCS',
      projectId: `ET-TEST-${Date.now().toString(36).toUpperCase()}`,
      projectType: 'Renewable Energy',
      developer: 'Test Developer',
      quantity: 1000,
      vintageYear: 2023,
      expiryDate: null,
      registrySerial: `TEST-VCS-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      docIpfsHash: `Qm${crypto.randomBytes(32).toString('hex')}`,
      creditType: 'voluntary',
      cbamEligible: false,
      bankingStatus: 'available',
      correspondingAdjustment: 'none',
      sdgTags: [7, 13],
      additionalityType: 'additionality_demonstrated',
      permanenceRating: 'high',
      coBenefitsVerified: false,
    });
  
  console.log('[TEST] Response status:', response.status);
  console.log('[TEST] Response body:', JSON.stringify(response.body, null, 2));
  
  await cleanupTestData();
  if (adminUser) {
    try {
      await safeQuery('DELETE FROM refresh_tokens WHERE user_id = $1', [adminUser.id]);
      await safeQuery('DELETE FROM user_sessions WHERE user_id = $1', [adminUser.id]);
      await safeQuery('DELETE FROM users WHERE id = $1', [adminUser.id]);
    } catch (e) {
      console.warn('Admin cleanup error:', e.message);
    }
  }
  await pool.end();
}

main().catch(e => {
  console.error('Test failed:', e);
  process.exit(1);
});

setTimeout(() => {
  console.error('Test timed out after 60 seconds');
  process.exit(1);
}, 60000);