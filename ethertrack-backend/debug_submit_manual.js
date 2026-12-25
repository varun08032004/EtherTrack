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

let app;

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
  
  // Create a test user manually with KYC approved
  const testEmail = `test_${Date.now()}@test.example.com`;
  const testPassword = 'TestPassword123!';
  const passwordHash = await bcrypt.hash(testPassword, 12);
  const otp = '123456';
  const otpHash = await bcrypt.hash(otp, 8);
  const otpExpires = new Date(Date.now() + 10 * 60 * 1000);
  
  const { rows } = await safeQuery(
    `INSERT INTO users
       (email, password_hash, full_name, company_name, designation, is_company_account,
        email_otp, email_otp_expires, otp_attempts, role, email_verified, is_active,
        kyc_status, kyc_verified_at, kyc_tier, kyc_verified_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,0,$9,TRUE,TRUE,
            'verified', NOW(), 'full', $10)
     RETURNING id, email, full_name, role`,
    [testEmail, passwordHash, 'Test User', null, null, false,
     otpHash, otpExpires, 'user', '86b43084-b164-4314-80b4-bafcbb04c6cc'] // using a dummy admin ID
  );
  
  const user = rows[0];
  console.log('[TEST] Created user:', user.id, user.email);
  
  app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use((req, res, next) => {
    console.log('[APP] Request:', req.method, req.path);
    next();
  });
  app.use('/api/auth', authRoutes);
  app.use('/api/kyc', kycRoutes);
  app.use('/api/portfolio', portfolioRoutes);
  
  const loginRes = await login(app, testEmail, 'TestPassword123!');
  const cookies = loginRes.headers['set-cookie'];
  
  console.log('[TEST] User logged in, cookies received');
  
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
  
  // Cleanup
  await safeQuery('DELETE FROM refresh_tokens WHERE user_id = $1', [user.id]);
  await safeQuery('DELETE FROM user_sessions WHERE user_id = $1', [user.id]);
  await safeQuery('DELETE FROM users WHERE id = $1', [user.id]);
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