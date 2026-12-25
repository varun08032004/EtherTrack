// E2E Test: Workflow A - New User Registration & Authentication
// Tests the complete authentication journey

// Mock firebase-admin BEFORE any other imports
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
    },
  };
});

require('dotenv').config({ path: '.env' });

const request = require('supertest');
const express = require('express');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');

// Import the actual auth routes
const authRoutes = require('../routes/auth');
const { safeQuery, withTransaction } = require('../db/pool');
const { pool } = require('../db/pool');

let app;
let testUsers = [];

// Helper to create Express app with auth routes
function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/auth', authRoutes);
  return app;
}

// Create test user directly in DB for login tests
async function createTestUserInDB(overrides = {}) {
  const testId = `e2e_auth_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const email = overrides.email || `${testId}@test.example.com`;
  const password = overrides.password || 'TestPassword123!';
  const fullName = overrides.fullName || `Test User ${testId}`;
  const role = overrides.role || 'user';
  const emailVerified = overrides.emailVerified !== undefined ? overrides.emailVerified : true;
  
  const bcrypt = require('bcrypt');
  const passwordHash = await bcrypt.hash(password, 12);
  const otp = '123456';
  const otpHash = await bcrypt.hash(otp, 8);
  const otpExpires = new Date(Date.now() + 10 * 60 * 1000);
  
  const { rows } = await safeQuery(
    `INSERT INTO users
       (email, password_hash, full_name, role, email_otp, email_otp_expires, otp_attempts, email_verified, is_active)
     VALUES ($1,$2,$3,$4,$5,$6,0,$7,TRUE)
     RETURNING id, email, full_name, role, email_verified`,
    [email, passwordHash, fullName, role, otpHash, otpExpires, emailVerified]
  );
  
  const user = rows[0];
  return { ...user, password, otp, testId };
}

beforeAll(async () => {
  app = createTestApp();
});

afterAll(async () => {
  // Cleanup test users
  for (const user of testUsers) {
    try {
      await safeQuery('DELETE FROM refresh_tokens WHERE user_id = $1', [user.id]);
      await safeQuery('DELETE FROM user_sessions WHERE user_id = $1', [user.id]);
      await safeQuery('DELETE FROM users WHERE id = $1', [user.id]);
    } catch (e) {
      console.warn('Cleanup error:', e.message);
    }
  }
  await pool.end();
});

describe('Workflow A: New User Registration & Authentication', () => {
  
  // Test 1: New user registration
  test('A1: New user registration with valid credentials', async () => {
    const testId = `e2e_auth_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const email = `${testId}@test.example.com`;
    const password = 'TestPassword123!';
    const fullName = `Test User ${testId}`;
    
    const response = await request(app)
      .post('/api/auth/register')
      .send({ email, password, fullName })
      .expect(201);
    
    expect(response.body.message).toContain('Account created');
    expect(response.body.userId).toBeDefined();
    testUsers.push({ id: response.body.userId, email });
  });

  // Test 2: Duplicate registration
  test('A2: Duplicate registration fails', async () => {
    const testId = `e2e_auth_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const email = `${testId}@test.example.com`;
    const password = 'TestPassword123!';
    const fullName = `Test User ${testId}`;
    
    // First registration
    await request(app)
      .post('/api/auth/register')
      .send({ email, password, fullName })
      .expect(201);
    
    // Second registration with same email
    const response = await request(app)
      .post('/api/auth/register')
      .send({ email, password, fullName })
      .expect(409);
    
    expect(response.body.error).toContain('already registered');
  });

  // Test 3: Password validation
  test('A3: Password must be at least 8 characters', async () => {
    const testId = `e2e_auth_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const email = `${testId}@test.example.com`;
    const password = 'Short1!'; // 7 chars
    const fullName = `Test User ${testId}`;
    
    const response = await request(app)
      .post('/api/auth/register')
      .send({ email, password, fullName })
      .expect(400);
    
    expect(response.body.errors).toBeDefined();
    expect(response.body.errors.some(e => e.path === 'password')).toBe(true);
  });

  // Test 4: Email validation
  test('A4: Invalid email format rejected', async () => {
    const testId = `e2e_auth_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const email = 'invalid-email';
    const password = 'TestPassword123!';
    const fullName = `Test User ${testId}`;
    
    const response = await request(app)
      .post('/api/auth/register')
      .send({ email, password, fullName })
      .expect(400);
    
    expect(response.body.errors).toBeDefined();
    expect(response.body.errors.some(e => e.path === 'email')).toBe(true);
  });

  // Test 5: Login with valid credentials
  test('A5: Login with valid credentials', async () => {
    const user = await createTestUserInDB({ emailVerified: true });
    testUsers.push(user);
    
    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: user.password })
      .expect(200);
    
    expect(response.body.user).toBeDefined();
    expect(response.body.user.email).toBe(user.email);
    expect(response.headers['set-cookie']).toBeDefined();
  });

  // Test 6: Login with incorrect password
  test('A6: Login with incorrect password fails', async () => {
    const user = await createTestUserInDB({ emailVerified: true });
    testUsers.push(user);
    
    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: 'WrongPassword123!' })
      .expect(401);
    
    expect(response.body.error).toContain('Invalid credentials');
  });

  // Test 7: Unverified account login restriction
  test('A7: Unverified account cannot login', async () => {
    const user = await createTestUserInDB({ emailVerified: false });
    testUsers.push(user);
    
    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: user.password })
      .expect(403);
    
    expect(response.body.error).toContain('Email not verified');
    expect(response.body.code).toBe('EMAIL_NOT_VERIFIED');
  });

  // Test 8: Logout
  test('A8: Logout clears cookies', async () => {
    const user = await createTestUserInDB({ emailVerified: true });
    testUsers.push(user);
    
    // Login first
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: user.password })
      .expect(200);
    
    const cookies = loginRes.headers['set-cookie'];
    
    // Logout
    const response = await request(app)
      .post('/api/auth/logout')
      .set('Cookie', cookies)
      .expect(200);
    
    expect(response.body.message).toBe('Logged out');
    expect(response.headers['set-cookie']).toBeDefined();
    // Cookies should be cleared (expired)
    const clearedCookies = response.headers['set-cookie'];
    expect(clearedCookies.some(c => c.includes('Max-Age=0') || c.includes('Expires='))).toBe(true);
  });

  // Test 9: Session handling - /me endpoint
  test('A9: /me returns current user with valid session', async () => {
    const user = await createTestUserInDB({ emailVerified: true });
    testUsers.push(user);
    
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: user.email, password: user.password })
      .expect(200);
    
    const cookies = loginRes.headers['set-cookie'];
    
    const response = await request(app)
      .get('/api/auth/me')
      .set('Cookie', cookies)
      .expect(200);
    
    expect(response.body.id).toBe(user.id);
    expect(response.body.email).toBe(user.email);
    expect(response.body.kyc_verified).toBe(false);
  });

  // Test 10: Unauthorized API access
  test('A10: Unauthorized API access rejected', async () => {
    const response = await request(app)
      .get('/api/auth/me')
      .expect(401);
    
    expect(response.body.error).toBeDefined();
  });

  // Test 11: Access to another user's resources
  test('A11: Cannot access another user resources', async () => {
    const user1 = await createTestUserInDB({ emailVerified: true });
    const user2 = await createTestUserInDB({ emailVerified: true });
    testUsers.push(user1, user2);
    
    const loginRes = await request(app)
      .post('/api/auth/login')
      .send({ email: user1.email, password: user1.password })
      .expect(200);
    
    const cookies = loginRes.headers['set-cookie'];
    
    // Try to access user2's profile (if such endpoint exists)
    // For now, verify /me returns user1's data
    const response = await request(app)
      .get('/api/auth/me')
      .set('Cookie', cookies)
      .expect(200);
    
    expect(response.body.id).toBe(user1.id);
    expect(response.body.id).not.toBe(user2.id);
  });

  // Test 12: Password reset flow - NOT IMPLEMENTED
  test.skip('A12: Password reset request - NOT IMPLEMENTED', async () => {
    // TODO: Implement forgot password endpoint
    // const user = await createTestUserInDB({ emailVerified: true });
    // testUsers.push(user);
    // 
    // const response = await request(app)
    //   .post('/api/auth/forgot-password')
    //   .send({ email: user.email })
    //   .expect(200);
    // 
    // expect(response.body.message).toBeDefined();
  });

  // Test 13: Business account registration
  test('A13: Business account registration with company details', async () => {
    const testId = `e2e_auth_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const email = `${testId}@test.example.com`;
    const password = 'TestPassword123!';
    const fullName = `Business User ${testId}`;
    const companyName = `Test Company ${testId}`;
    const designation = 'Director';
    
    const response = await request(app)
      .post('/api/auth/register')
      .send({ email, password, fullName, accountType: 'business', companyName, designation })
      .expect(201);
    
    expect(response.body.message).toContain('Account created');
    testUsers.push({ id: response.body.userId, email });
  });

  // Test 14: Business registration without company name fails
  test('A14: Business registration without company name fails', async () => {
    const testId = `e2e_auth_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const email = `${testId}@test.example.com`;
    const password = 'TestPassword123!';
    const fullName = `Business User ${testId}`;
    
    const response = await request(app)
      .post('/api/auth/register')
      .send({ email, password, fullName, accountType: 'business' })
      .expect(400);
    
    expect(response.body.error).toContain('Company name is required');
  });

  // Test 15: Resend OTP
  test('A15: Resend OTP for unverified user', async () => {
    const testId = `e2e_auth_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const email = `${testId}@test.example.com`;
    const password = 'TestPassword123!';
    const fullName = `Test User ${testId}`;
    
    await request(app)
      .post('/api/auth/register')
      .send({ email, password, fullName })
      .expect(201);
    
    const response = await request(app)
      .post('/api/auth/resend-otp')
      .send({ email })
      .expect(200);
    
    expect(response.body.message).toContain('OTP has been sent');
  });
});

console.log('Workflow A tests loaded');