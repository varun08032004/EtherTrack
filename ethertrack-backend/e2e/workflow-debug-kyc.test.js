// E2E Test: Debug KYC Submission
const request = require('supertest');
const express = require('express');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const bcrypt = require('bcrypt');

const authRoutes = require('../routes/auth');
const walletRoutes = require('../routes/wallet');
const kycRoutes = require('../routes/kyc');
const { safeQuery, withTransaction, pool } = require('../db/pool');
const { createTestUser, createKYCSubmission, approveKYC, cleanupTestData, verifyConnection } = require('../e2e-setup');

let app;
let testUsers = [];
let adminUser = null;

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/auth', authRoutes);
  app.use('/api/kyc', kycRoutes);
  app.use('/api/wallet', walletRoutes);
  return app;
}

beforeAll(async () => {
  app = createTestApp();
  await cleanupTestData();
  adminUser = await createTestUser({ email: 'admin@test.com', role: 'admin', isCompanyAccount: false });
  await pool.query(`UPDATE users SET kyc_status='verified', kyc_verified_at=NOW(), kyc_tier='full' WHERE id=$1`, [adminUser.id]);
});

afterAll(async () => {
  await cleanupTestData();
  await pool.end();
});

describe('Debug KYC Submission', () => {
  test('Debug KYC submission pool', async () => {
    const user = await createTestUser({});
    console.log('User created:', user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    console.log('KYC submission created:', submission);
    
    expect(submission).toBeDefined();
    expect(submission.id).toBeDefined();
  });
});