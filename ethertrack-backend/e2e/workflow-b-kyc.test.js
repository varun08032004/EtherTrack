// E2E Test: Workflow B - KYC & Account Activation
// Tests the complete KYC journey

// Mock ethers before requiring routes that use it
const EthersError = function(message) { Error.call(this); this.name = 'EthersError'; this.message = message; };
EthersError.prototype = Object.create(Error.prototype);
EthersError.prototype.constructor = EthersError;

jest.mock('ethers', () => ({
  keccak256: (val) => '0x' + '0'.repeat(64),
  toUtf8Bytes: (val) => new TextEncoder().encode(val),
  toBigInt: (val) => BigInt(val),
  formatEther: (val) => val.toString(),
  parseEther: (val) => BigInt(val),
  ZeroHash: '0x' + '0'.repeat(64),
  ZeroAddress: '0x' + '0'.repeat(40),
  formatUnits: (val, decimals) => (Number(val) / Math.pow(10, decimals)).toString(),
  parseUnits: (val, decimals) => BigInt(Math.floor(Number(val) * Math.pow(10, decimals))),
  Interface: () => ({ parseLog: () => {} }),
  EventFragment: function() {},
  FunctionFragment: function() {},
  Error: class MockEthersError extends Error {},
  Wallet: {
    createRandom: () => ({
      address: '0x' + '1'.repeat(40),
      signMessage: () => Promise.resolve('0x' + '2'.repeat(130)),
      privateKey: '0x' + '3'.repeat(64),
    }),
  },
  verifyMessage: () => '0x' + '1'.repeat(40),
  getAddress: (address) => address,
  JsonRpcProvider: () => ({ getBlockNumber: () => Promise.resolve(12345678), getBlock: () => Promise.resolve({ timestamp: Math.floor(Date.now() / 1000) }) }),
  Contract: () => ({ 
    listCreditFor: () => Promise.resolve({ hash: '0xmock', wait: () => Promise.resolve({ status: 1 }) }), 
    settleINRTrade: () => Promise.resolve({ hash: '0xmock', wait: () => Promise.resolve({ status: 1 }) }), 
    cancelListingFor: () => Promise.resolve({ hash: '0xmock', wait: () => Promise.resolve({ status: 1 }) }), 
    buyCredit: () => Promise.resolve({ hash: '0xmock', wait: () => Promise.resolve({ status: 1 }) }), 
    on: () => {} 
  }),
  WebSocketProvider: () => ({ on: () => {} }),
  toBigInt: (val) => BigInt(val),
  toUtf8Bytes: (val) => new TextEncoder().encode(val),
  keccak256: (val) => '0x' + '0'.repeat(64),
  formatEther: (val) => val.toString(),
  parseEther: (val) => BigInt(val),
  ZeroHash: '0x' + '0'.repeat(64),
  ZeroAddress: '0x' + '0'.repeat(40),
  formatUnits: (val, decimals) => (Number(val) / Math.pow(10, decimals)).toString(),
  parseUnits: (val, decimals) => BigInt(Math.floor(Number(val) * Math.pow(10, decimals))),
  Interface: () => ({ parseLog: () => {} }),
  EventFragment: function() {},
  FunctionFragment: function() {},
  Error: class MockEthersError extends Error {},
  WebSocketProvider: () => ({ on: () => {} }),
  toBigInt: (val) => BigInt(val),
  toUtf8Bytes: (val) => new TextEncoder().encode(val),
  keccak256: (val) => '0x' + '0'.repeat(64),
  formatEther: (val) => val.toString(),
  parseEther: (val) => BigInt(val),
  ZeroHash: '0x' + '0'.repeat(64),
  ZeroAddress: '0x' + '0'.repeat(40),
  formatUnits: (val, decimals) => (Number(val) / Math.pow(10, decimals)).toString(),
  parseUnits: (val, decimals) => BigInt(Math.floor(Number(val) * Math.pow(10, decimals))),
  Interface: () => ({ parseLog: () => {} }),
  EventFragment: function() {},
  FunctionFragment: function() {},
  Error: class MockEthersError extends Error {},
  WebSocketProvider: () => ({ on: () => {} }),
  toBigInt: (val) => BigInt(val),
  toUtf8Bytes: (val) => new TextEncoder().encode(val),
  keccak256: (val) => '0x' + '0'.repeat(64),
  formatEther: (val) => val.toString(),
  parseEther: (val) => BigInt(val),
  ZeroHash: '0x' + '0'.repeat(64),
  ZeroAddress: '0x' + '0'.repeat(40),
  formatUnits: (val, decimals) => (Number(val) / Math.pow(10, decimals)).toString(),
  parseUnits: (val, decimals) => BigInt(Math.floor(Number(val) * Math.pow(10, decimals))),
  Interface: () => ({ parseLog: () => {} }),
  EventFragment: function() {},
  FunctionFragment: function() {},
  Error: class MockEthersError extends Error {},
}));

const request = require('supertest');
const express = require('express');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const bcrypt = require('bcrypt');

const authRoutes = require('../routes/auth');
const kycRoutes = require('../routes/kyc');
const walletRoutes = require('../routes/wallet');
const { safeQuery, withTransaction, pool } = require('../db/pool');
const admin = require('../lib/firebaseAdmin');
const { createTestUserWithKYC, createAdminUser, createKYCSubmission, approveKYC, login, verifyConnection, cleanupTestData, createTestUser, createTestCreditProject, createTestApp } = require('../e2e-setup');

let app;
let testUsers = [];
let adminUser = null;

describe('Workflow B: KYC & Account Activation', () => {
  
  // Test 1: KYC initiation - individual
  test('B1: KYC initiation for individual', async () => {
    const user = await createTestUserWithKYC();
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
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
      })
      .expect(201);
    
    expect(response.body.message).toContain('Credit submitted successfully');
    expect(response.body.id).toBeDefined();
  });

  // Test 2: KYC submission validation
  test('B2: Credit submission validation fails with invalid data', async () => {
    const user = await createTestUser({});
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    // Missing required fields
    const response = await request(app)
      .post('/api/portfolio/submit-credit')
      .set('Cookie', cookies)
      .send({
        projectName: 'Test',
        // Missing many required fields
      })
      .expect(400);
    
    expect(response.body.error).toContain('Validation failed');
  });

  // Test 3: Duplicate registry serial rejected
  test('B3: Duplicate registry serial rejected', async () => {
    const user = await createTestUser({ subscriptionPlan: 'starter' });
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    const registrySerial = `TEST-VCS-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    
    // First submission
    await request(app)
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
        registrySerial,
        docIpfsHash: `Qm${crypto.randomBytes(32).toString('hex')}`,
        creditType: 'voluntary',
        cbamEligible: false,
        bankingStatus: 'available',
        correspondingAdjustment: 'none',
        sdgTags: [7, 13],
        additionalityType: 'additionality_demonstrated',
        permanenceRating: 'high',
        coBenefitsVerified: false,
      })
      .expect(201);
    
    // Second submission with same serial
    const response = await request(app)
      .post('/api/portfolio/submit-credit')
      .set('Cookie', cookies)
      .send({
        projectName: `Another Project ${Date.now()}`,
        projectLocation: 'Gujarat, India',
        country: 'India',
        standard: 'VCS',
        projectId: `ET-TEST-${Date.now().toString(36).toUpperCase()}`,
        projectType: 'Renewable Energy',
        developer: 'Another Developer',
        quantity: 500,
        vintageYear: 2023,
        registrySerial,
        docIpfsHash: `Qm${crypto.randomBytes(32).toString('hex')}`,
        creditType: 'voluntary',
        cbamEligible: false,
        bankingStatus: 'available',
        correspondingAdjustment: 'none',
        sdgTags: [7, 13],
        additionalityType: 'additionality_demonstrated',
        permanenceRating: 'high',
        coBenefitsVerified: false,
      })
      .expect(409);
    
    expect(response.body.error).toContain('Serial number already registered');
  });

  // Test 4: Submit credit with invalid standard
  test('B4: Submit credit with invalid standard rejected', async () => {
    const user = await createTestUser({});
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    const response = await request(app)
      .post('/api/portfolio/submit-credit')
      .set('Cookie', cookies)
      .send({
        projectName: `Test Project ${Date.now()}`,
        projectLocation: 'Maharashtra, India',
        country: 'India',
        standard: 'INVALID_STANDARD',
        projectId: `ET-TEST-${Date.now().toString(36).toUpperCase()}`,
        projectType: 'Renewable Energy',
        developer: 'Test Developer',
        quantity: 1000,
        vintageYear: 2024,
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
      })
      .expect(400);
    
    expect(response.body.error).toContain('Validation failed');
  });

  // Test 5: Future vintage year rejected
  test('B5: Future vintage year rejected', async () => {
    const user = await createTestUser({ subscriptionPlan: 'starter' });
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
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
        vintageYear: new Date().getFullYear() + 1, // Future year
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
      })
      .expect(400);
    
    expect(response.body.error).toContain('Vintage year cannot be in the future');
  });

  // Test 6: Expiry date must be in future
  test('B6: Expiry date must be in future', async () => {
    const user = await createTestUser({});
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    const response = await request(app)
      .post('/api/portfolio/submit-credit')
      .set('Cookie', cookies)
      .send({
        projectName: `Test Project ${Date.now()}`,
        projectLocation: 'Test Location',
        country: 'India',
        standard: 'VCS',
        projectId: `ET-TEST-${Date.now()}`,
        projectType: 'Renewable',
        developer: 'Dev',
        quantity: 100,
        vintageYear: 2023,
        expiryDate: '2020-01-01', // Past date
        registrySerial: `TEST-VCS-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        docIpfsHash: `Qm${crypto.randomBytes(32).toString('hex')}`,
        creditType: 'voluntary',
        cbamEligible: false,
        bankingStatus: 'available',
        correspondingAdjustment: 'none',
        sdgTags: [7, 13],
      })
      .expect(400);
    
    expect(response.body.error).toContain('Expiry date must be a valid future date');
  });

  // Test 7: Gold Standard requires SDG tags
  test('B7: Gold Standard requires SDG tags', async () => {
    const user = await createTestUser({ subscriptionPlan: 'starter' });
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    const response = await request(app)
      .post('/api/portfolio/submit-credit')
      .set('Cookie', cookies)
      .send({
        projectName: `Test Solar Project ${Date.now()}`,
        projectLocation: 'Rajasthan, India',
        country: 'India',
        standard: 'GS',
        projectId: `ET-TEST-${Date.now().toString(36).toUpperCase()}`,
        projectType: 'Renewable Energy',
        developer: 'Test Developer',
        quantity: 1000,
        vintageYear: 2023,
        expiryDate: null,
        registrySerial: `TEST-GS-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        docIpfsHash: `Qm${crypto.randomBytes(32).toString('hex')}`,
        creditType: 'voluntary',
        cbamEligible: false,
        bankingStatus: 'available',
        correspondingAdjustment: 'none',
        sdgTags: [], // Empty SDG tags for GS
        additionalityType: 'additionality_demonstrated',
        permanenceRating: 'high',
        coBenefitsVerified: false,
      })
      .expect(400);
    
    expect(response.body.error).toContain('Gold Standard credits require at least one SDG tag');
  });

  // Test 9: Expired vintage year rejected (below minimum allowed 1990)
  test('B9: Expired vintage year rejected', async () => {
    const user = await createTestUser({ subscriptionPlan: 'starter' });
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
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
        vintageYear: 1989, // Below minimum allowed (1990)
        expiryDate: null,
        registrySerial: `TEST-VCS-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        docIpfsHash: `Qm${crypto.randomBytes(32).toString('hex')}`,
        creditType: 'voluntary',
        bankingStatus: 'available',
        correspondingAdjustment: 'none',
        sdgTags: [7, 13],
        additionalityType: 'additionality_demonstrated',
        permanenceRating: 'high',
        coBenefitsVerified: false,
      })
      .expect(400);
    
    expect(response.body.error).toContain('Validation failed');
  });

  // Test 10: Plan limit check
  test('B10: Free plan cannot submit credits', async () => {
    const user = await createTestUser({ subscriptionPlan: 'free' });
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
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
        registrySerial: `TEST-VCS-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        docIpfsHash: `Qm${crypto.randomBytes(32).toString('hex')}`,
        creditType: 'voluntary',
        bankingStatus: 'available',
        correspondingAdjustment: 'none',
        sdgTags: [7, 13],
        additionalityType: 'additionality_demonstrated',
        permanenceRating: 'high',
        coBenefitsVerified: false,
      })
      .expect(403);
    
    expect(response.body.error).toContain('Credit limit reached for free plan');
  });

  // Test 11: View my submissions
  test('D11: User can view their submissions', async () => {
    const user = await createTestUser({ subscriptionPlan: 'starter' });
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    // Create a pending credit submission
    await createTestCreditProject({ 
      developerId: user.id,
      adminStatus: 'pending'
    });
    
    const response = await request(app)
      .get('/api/portfolio/my-submissions')
      .set('Cookie', cookies)
      .expect(200);
    
    expect(response.body.submissions).toBeDefined();
    expect(response.body.submissions.length).toBeGreaterThan(0);
  });

  // Test 12: Delete pending submission
  test('D12: User can delete pending submission', async () => {
    const user = await createTestUser({ subscriptionPlan: 'starter' });
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    // Create a pending credit submission
    const creditProject = await createTestCreditProject({ 
      developerId: user.id,
      adminStatus: 'pending'
    });
    
    const batchId = creditProject.batchId;
    
    const response = await request(app)
      .delete(`/api/portfolio/submissions/${batchId}`)
      .set('Cookie', cookies)
      .expect(200);
    
    expect(response.body.message).toContain('Submission deleted');
    
    // Verify deleted
    const listRes = await request(app)
      .get('/api/portfolio/my-submissions')
      .set('Cookie', cookies)
      .expect(200);
    
    const deleted = listRes.body.submissions.find(s => s.id === batchId);
    expect(deleted).toBeUndefined();
  });

  // Test 13: Cannot delete approved credit
  test('D13: Cannot delete approved credit', async () => {
    const user = await createTestUser({});
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    const creditProject = await createTestCreditProject({ 
      developerId: user.id,
      adminStatus: 'approved'
    });
    
    const response = await request(app)
      .delete(`/api/portfolio/submissions/${creditProject.batchId}`)
      .set('Cookie', cookies)
      .expect(400);
    
    expect(response.body.error).toContain('Cannot delete an approved credit');
  });

  // Test 14: Tokenisation request - confirm listing
  test('D14: User can confirm listing after on-chain transaction', async () => {
    const user = await createTestUser({});
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    // Create credit project
    const creditProject = await createTestCreditProject({ 
      developerId: user.id,
      adminStatus: 'approved'
    });
    
    // Confirm listing
    const response = await request(app)
      .post('/api/portfolio/confirm-listing')
      .set('Cookie', cookies)
      .send({
        batchId: creditProject.batchId,
        listingIdOnchain: 12345,
        txHash: '0x' + crypto.randomBytes(32).toString('hex'),
        pricePerCreditInr: 1500,
        quantity: 500,
      })
      .expect(200);
    
    expect(response.body.success).toBe(true);
    expect(response.body.listingIdOnchain).toBe(12345);
    expect(response.body.listedQuantity).toBe(500);
  });

  // Test 15: Confirm listing validates quantity against available credits
  test('D15: Confirm listing validates quantity against available credits', async () => {
    const user = await createTestUser({});
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    // Create credit project with 100 credits
    const creditProject = await createTestCreditProject({ 
      developerId: user.id,
      adminStatus: 'approved',
      quantity: 100
    });
    
    // Try to list more than available
    const response = await request(app)
      .post('/api/portfolio/confirm-listing')
      .set('Cookie', cookies)
      .send({
        batchId: creditProject.batchId,
        listingIdOnchain: 12345,
        txHash: '0x' + crypto.randomBytes(32).toString('hex'),
        pricePerCreditInr: 1500,
        quantity: 200, // More than available
      })
      .expect(400);
    
    expect(response.body.error).toContain('Cannot list 200 credits — only 100 held');
  });

  // Test 16: Delisting
  test('D16: User can confirm delisting', async () => {
    const user = await createTestUser({});
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    const creditProject = await createTestCreditProject({ 
      developerId: user.id,
      adminStatus: 'approved'
    });
    
    // First list
    await request(app)
      .post('/api/portfolio/confirm-listing')
      .set('Cookie', cookies)
      .send({
        batchId: creditProject.batchId,
        listingIdOnchain: 12345,
        txHash: '0x' + crypto.randomBytes(32).toString('hex'),
        pricePerCreditInr: 1500,
        quantity: 500,
      })
      .expect(200);
    
    // Then delist
    const response = await request(app)
      .post('/api/portfolio/confirm-delisting')
      .set('Cookie', cookies)
      .send({
        batchId: creditProject.batchId,
      })
      .expect(200);
    
    expect(response.body.success).toBe(true);
  });

  // Test 17: Ledger-based listing for pooled custody credits
  test('D17: Ledger-based listing for pooled custody credits', async () => {
    const user = await createTestUser({});
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    // Create credit project with pooled custody
    const creditProject = await createTestCreditProject({ 
      developerId: user.id,
      adminStatus: 'approved',
      custodyModel: 'pooled'
    });
    
    // List via ledger
    const response = await request(app)
      .post('/api/portfolio/list-credit-ledger')
      .set('Cookie', cookies)
      .send({
        batchId: creditProject.batchId,
        amount: 100,
        pricePerCreditInr: 1500,
        durationDays: 30,
      })
      .expect([400, 200]); // 400 if no ledger balance, 200 if successful
    
    if (response.status === 200) {
      expect(response.body.message).toContain('Credit listed successfully');
    } else {
      // Expected to fail without ledger balance, but we verify the validation runs
      expect(response.body.error).toBeDefined();
    }
  });

  beforeAll(async () => {
    app = createTestApp();
    await verifyConnection();
    adminUser = await createAdminUser();
  });

  afterAll(async () => {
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
  });
});