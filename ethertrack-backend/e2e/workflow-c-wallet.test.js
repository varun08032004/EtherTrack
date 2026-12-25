// E2E Test: Workflow C - Wallet & Account Creation
// Tests wallet creation, binding, and account activation after KYC

jest.mock('ethers', () => {
  let walletCounter = 0;
  let lastWalletAddress = '0x' + '1'.repeat(40);
  const ethers = {
    Wallet: { 
      createRandom: () => {
        walletCounter++;
        lastWalletAddress = '0x' + walletCounter.toString(16).padStart(40, '1');
        return { 
          address: lastWalletAddress, 
          signMessage: () => Promise.resolve('0x' + '2'.repeat(130)), 
          privateKey: '0x' + '3'.repeat(64) 
        };
      } 
    },
    verifyMessage: () => lastWalletAddress,
    getAddress: (address) => address,
    JsonRpcProvider: () => ({ getBlockNumber: () => Promise.resolve(12345678), getBlock: () => Promise.resolve({ timestamp: Math.floor(Date.now() / 1000) }) }),
    Contract: () => ({ listCreditFor: () => Promise.resolve({ hash: '0xmock', wait: () => Promise.resolve({ status: 1 }) }), settleINRTrade: () => Promise.resolve({ hash: '0xmock', wait: () => Promise.resolve({ status: 1 }) }), cancelListingFor: () => Promise.resolve({ hash: '0xmock', wait: () => Promise.resolve({ status: 1 }) }), buyCredit: () => Promise.resolve({ hash: '0xmock', wait: () => Promise.resolve({ status: 1 }) }), on: () => {} }),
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
    EventFragment: class EventFragment {},
    FunctionFragment: class FunctionFragment {},
    Error: class EthersError extends Error {},
  };
  return { ...ethers, ethers, default: { ...ethers, ethers } };
});

jest.mock('../services/minter', () => ({
  verifyKYCOnChain: () => Promise.resolve({ success: true, txHash: '0xmock', skipped: false }),
  mintApprovedCredit: () => Promise.resolve({ success: true, txHash: '0xmock' }),
  linkWalletOnChain: () => Promise.resolve({ success: true, txHash: '0xmock' }),
  isUserKYCVerified: () => Promise.resolve(true),
  getLiveETHRate: () => Promise.resolve('2000'),
}));

jest.mock('../services/cacheStrategy', () => ({
  getWalletBalance: jest.fn().mockResolvedValue({ balance: '1000', locked: '0' }),
  invalidateUserCache: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../services/email', () => ({
  sendWalletConnectedEmail: jest.fn().mockResolvedValue(undefined),
  sendDepositConfirmedEmail: jest.fn().mockResolvedValue(undefined),
  sendWithdrawalProcessedEmail: jest.fn().mockResolvedValue(undefined),
  sendWithdrawalFailedEmail: jest.fn().mockResolvedValue(undefined),
  sendBankAccountAddedEmail: jest.fn().mockResolvedValue(undefined),
  sendBankAccountRemovedEmail: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('razorpay', () => {
  const mockOrdersCreate = jest.fn().mockImplementation(() => {
    console.log('[mock] orders.create called');
    return Promise.resolve({ id: 'order_test', amount: 10000, currency: 'INR', status: 'created' });
  });
  const mockPaymentsFetch = jest.fn().mockResolvedValue({ id: 'pay_test', status: 'captured', amount: 10000, currency: 'INR' });
  const mockVerifySignature = jest.fn().mockReturnValue(true);
  
  const RazorpayMock = function(key_id, key_secret) {
    console.log('[mock] Razorpay constructor called with:', key_id, key_secret);
    this.orders = { create: mockOrdersCreate };
    this.payments = { fetch: jest.fn().mockResolvedValue({ id: 'pay_test', status: 'captured', amount: 10000, currency: 'INR' }) };
    this.utils = { verifyPaymentSignature: jest.fn().mockReturnValue(true) };
  };
  
  // Return the constructor directly so require('razorpay') gets the constructor
  return RazorpayMock;
});

// Set Razorpay test credentials
process.env.RAZORPAY_KEY_ID = 'rzp_test_key';
process.env.RAZORPAY_KEY_SECRET = 'rzp_test_secret';

console.log('[test-file] Before ethers require');
const ethers = require('ethers');
console.log('[test-file] ethers:', typeof ethers, ethers ? Object.keys(ethers) : 'undefined');
console.log('[test-file] ethers.Wallet:', ethers?.Wallet);

const request = require('supertest');
const express = require('express');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const bcrypt = require('bcrypt');

const authRoutes = require('../routes/auth');
const walletRoutes = require('../routes/wallet');
const kycRoutes = require('../routes/kyc');
const { safeQuery, withTransaction, pool } = require('../db/pool');
const { createTestUser, createKYCSubmission, approveKYC, cleanupTestData, verifyConnection, TEST_PREFIX } = require('../e2e-setup');

let app;
let testUsers = [];
let adminUser = null;

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser(process.env.COOKIE_SECRET));
  app.use((req, res, next) => {
    console.log('Request cookies:', req.cookies);
    console.log('Request headers cookie:', req.headers.cookie);
    next();
  });
  app.use('/api/auth', authRoutes);
  app.use('/api/kyc', kycRoutes);
  app.use('/api/wallet', walletRoutes);
  return app;
}

function login(app, email, password) {
  return request(app)
    .post('/api/auth/login')
    .send({ email, password });
}

beforeAll(async () => {
  app = createTestApp();
  await verifyConnection();
  adminUser = await createTestUser({ role: 'admin' });
});

beforeEach(async () => {
  // Clean up test data between tests to ensure isolation
  await cleanupTestData();
  // Additionally clear any wallet addresses that might have leaked due to FK constraints
  await safeQuery(`UPDATE users SET wallet_address = NULL, wallet_bound_at = NULL WHERE email LIKE $1`, [`%${TEST_PREFIX}%`]);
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

describe('Workflow C: Wallet & Account Creation', () => {
  
  // Test 1: Wallet binding after KYC approval
  test('C1: User can bind MetaMask wallet after KYC approval', async () => {
    const user = await createTestUser({});
    testUsers.push(user);
    
    // Complete KYC
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password).expect(200);
    // Parse set-cookie headers to extract just name=value pairs for Cookie header
    const setCookieHeaders = loginRes.headers['set-cookie'] || [];
    const cookies = setCookieHeaders.map(c => c.split(';')[0]).join('; ');
    
    // Generate wallet challenge
    const challengeRes = await request(app)
      .get('/api/wallet/challenge')
      .set('Cookie', cookies)
      .expect(200);
    
    expect(challengeRes.body.message).toBeDefined();
    expect(challengeRes.body.ts).toBeDefined();
    
    // Create a test wallet
    const wallet = ethers.Wallet.createRandom();
    const message = challengeRes.body.message;
    const signature = await wallet.signMessage(message);
    
    // Bind wallet
    const bindRes = await request(app)
      .post('/api/wallet/bind')
      .set('Cookie', cookies)
      .send({
        walletAddress: wallet.address,
        signature,
        message,
      });
    console.log('Bind response status:', bindRes.status);
    console.log('Bind response body:', JSON.stringify(bindRes.body, null, 2));
    expect(bindRes.status).toBe(200);
    
    expect(bindRes.body.message).toContain('Wallet bound successfully');
    expect(bindRes.body.walletAddress.toLowerCase()).toBe(wallet.address.toLowerCase());
  });

  // Test 2: Wallet binding without KYC fails
  test('C2: Wallet binding fails without KYC verification', async () => {
    const user = await createTestUser({});
    testUsers.push(user);
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    const challengeRes = await request(app)
      .get('/api/wallet/challenge')
      .set('Cookie', cookies)
      .expect(200);
    
    const wallet = ethers.Wallet.createRandom();
    const message = challengeRes.body.message;
    const signature = await wallet.signMessage(message);
    
    const bindRes = await request(app)
      .post('/api/wallet/bind')
      .set('Cookie', cookies)
      .send({
        walletAddress: wallet.address,
        signature,
        message,
      })
      .expect(400); // Should fail - KYC not verified
    
    expect(bindRes.body.error).toBeDefined();
  });

  // Test 3: Wallet address stored as lowercase
  test('C3: Wallet address stored as lowercase', async () => {
    const user = await createTestUser({});
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    const challengeRes = await request(app)
      .get('/api/wallet/challenge')
      .set('Cookie', cookies)
      .expect(200);
    
    const wallet = ethers.Wallet.createRandom();
    // Use checksummed address
    const checksummedAddress = ethers.getAddress(wallet.address);
    const message = challengeRes.body.message;
    const signature = await wallet.signMessage(message);
    
    await request(app)
      .post('/api/wallet/bind')
      .set('Cookie', cookies)
      .send({
        walletAddress: checksummedAddress,
        signature,
        message,
      })
      .expect(200);
    
    // Verify stored as lowercase
    const statusRes = await request(app)
      .get('/api/wallet/status')
      .set('Cookie', cookies)
      .expect(200);
    
    expect(statusRes.body.walletAddress).toBe(wallet.address.toLowerCase());
  });

  // Test 4: Wallet already bound to another account
  test('C4: Cannot bind wallet already bound to another account', async () => {
    const user1 = await createTestUser({});
    const user2 = await createTestUser({});
    testUsers.push(user1, user2);
    
    // User1 completes KYC and binds wallet
    const submission1 = await createKYCSubmission(user1.id, { idType: 'pan' });
    await approveKYC(user1.id, submission1.id, { adminId: adminUser.id });
    
    const loginRes1 = await login(app, user1.email, user1.password);
    const cookies1 = loginRes1.headers['set-cookie'];
    
    const challengeRes1 = await request(app)
      .get('/api/wallet/challenge')
      .set('Cookie', cookies1)
      .expect(200);
    
    const wallet = ethers.Wallet.createRandom();
    const message = challengeRes1.body.message;
    const signature = await wallet.signMessage(message);
    
    await request(app)
      .post('/api/wallet/bind')
      .set('Cookie', cookies1)
      .send({
        walletAddress: wallet.address,
        signature,
        message,
      })
      .expect(200);
    
    // User2 tries to bind same wallet
    const submission2 = await createKYCSubmission(user2.id, { idType: 'aadhaar' });
    await approveKYC(user2.id, submission2.id, { adminId: adminUser.id });
    
    const loginRes2 = await login(app, user2.email, user2.password);
    const cookies2 = loginRes2.headers['set-cookie'];
    
    const challengeRes2 = await request(app)
      .get('/api/wallet/challenge')
      .set('Cookie', cookies2)
      .expect(200);
    
    const message2 = challengeRes2.body.message;
    const signature2 = await wallet.signMessage(message2);
    
    const bindRes = await request(app)
      .post('/api/wallet/bind')
      .set('Cookie', cookies2)
      .send({
        walletAddress: wallet.address,
        signature: signature2,
        message: message2,
      })
      .expect(409);
    
    expect(bindRes.body.code).toBe('WALLET_TAKEN');
  });

  // Test 5: Cannot bind second wallet to same account
  test('C5: Cannot bind second wallet to same account', async () => {
    const user = await createTestUser({});
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    // Bind first wallet
    const challengeRes1 = await request(app)
      .get('/api/wallet/challenge')
      .set('Cookie', cookies)
      .expect(200);
    
    const wallet1 = ethers.Wallet.createRandom();
    const message1 = challengeRes1.body.message;
    const signature1 = await wallet1.signMessage(message1);
    
    await request(app)
      .post('/api/wallet/bind')
      .set('Cookie', cookies)
      .send({
        walletAddress: wallet1.address,
        signature: signature1,
        message: message1,
      })
      .expect(200);
    
    // Try to bind second wallet
    const challengeRes2 = await request(app)
      .get('/api/wallet/challenge')
      .set('Cookie', cookies)
      .expect(200);
    
    const wallet2 = ethers.Wallet.createRandom();
    const message2 = challengeRes2.body.message;
    const signature2 = await wallet2.signMessage(message2);
    
    const bindRes = await request(app)
      .post('/api/wallet/bind')
      .set('Cookie', cookies)
      .send({
        walletAddress: wallet2.address,
        signature: signature2,
        message: message2,
      })
      .expect(409);
    
    expect(bindRes.body.code).toBe('WALLET_ALREADY_BOUND');
  });

  // Test 6: Wallet status endpoint
  test('C6: Wallet status shows correct info', async () => {
    const user = await createTestUser({});
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    // Before binding
    let statusRes = await request(app)
      .get('/api/wallet/status')
      .set('Cookie', cookies)
      .expect(200);
    
    expect(statusRes.body.walletBound).toBe(false);
    expect(statusRes.body.walletAddress).toBeNull();
    expect(statusRes.body.kycVerified).toBe(true);
    expect(statusRes.body.nodalModel).toBe(true);
    
    // Bind wallet
    const challengeRes = await request(app)
      .get('/api/wallet/challenge')
      .set('Cookie', cookies)
      .expect(200);
    
    const wallet = ethers.Wallet.createRandom();
    const message = challengeRes.body.message;
    const signature = await wallet.signMessage(message);
    
    await request(app)
      .post('/api/wallet/bind')
      .set('Cookie', cookies)
      .send({
        walletAddress: wallet.address,
        signature,
        message,
      })
      .expect(200);
    
    // After binding
    statusRes = await request(app)
      .get('/api/wallet/status')
      .set('Cookie', cookies)
      .expect(200);
    
    expect(statusRes.body.walletBound).toBe(true);
    expect(statusRes.body.walletAddress).toBe(wallet.address.toLowerCase());
    expect(statusRes.body.boundAt).toBeDefined();
  });

  // Test 7: INR wallet balance
  test('C7: INR wallet balance retrieval', async () => {
    const user = await createTestUser({});
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    const balanceRes = await request(app)
      .get('/api/wallet/balance')
      .set('Cookie', cookies)
      .expect(200);
    
    expect(balanceRes.body.balance).toBeDefined();
    expect(balanceRes.body.balanceLocked).toBeDefined();
    expect(balanceRes.body.transactions).toBeDefined();
  });

  // Test 8: Deposit create order (requires KYC)
  test('C8: Deposit create order requires KYC', async () => {
    const user = await createTestUser({}); // No KYC
    testUsers.push(user);
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    const response = await request(app)
      .post('/api/wallet/deposit/create-order')
      .set('Cookie', cookies)
      .send({ amount: 1000, method: 'upi' })
      .expect(403);
    
    expect(response.body.code).toBe('KYC_REQUIRED');
  });

  // Test 9: Deposit create order works after KYC
  test('C9: Deposit create order works after KYC', async () => {
    const user = await createTestUser({});
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    const response = await request(app)
      .post('/api/wallet/deposit/create-order')
      .set('Cookie', cookies)
      .send({ amount: 1000, method: 'upi' })
      .expect(200);
    
    expect(response.body.orderId).toBeDefined();
    expect(response.body.amount).toBe(1000);
    expect(response.body.keyId).toBeDefined();
  });

  // Test 10: Withdrawal requires KYC
  test('C10: Withdrawal requires KYC', async () => {
    const user = await createTestUser({}); // No KYC
    testUsers.push(user);
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    const response = await request(app)
      .post('/api/wallet/withdraw')
      .set('Cookie', cookies)
      .send({
        amount: 100,
        accountNumber: '1234567890',
        ifsc: 'HDFC0001234',
        accountName: 'Test User',
        idempotencyKey: `withdraw_${crypto.randomUUID()}`,
      })
      .expect(403);
    
    expect(response.body.code).toBe('KYC_REQUIRED');
  });

  // Test 11: Bank account management
  test('C11: User can add and view bank accounts', async () => {
    console.log('[TEST C11] Starting test');
    const user = await createTestUser({});
    console.log('[TEST C11] User created:', user.id);
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    console.log('[TEST C11] KYC submission created:', submission.id);
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    console.log('[TEST C11] KYC approved');
    
    const loginRes = await login(app, user.email, user.password);
    console.log('[TEST C11] Login status:', loginRes.status);
    const cookies = loginRes.headers['set-cookie'];
    
    // Add bank account
    console.log('[TEST C11] Making bank account add request');
    const addRes = await request(app)
      .post('/api/wallet/bank-accounts')
      .set('Cookie', cookies)
      .send({
        accountName: 'Test User',
        accountNumber: '1234567890',
        ifsc: 'HDFC0001234',
        bankName: 'HDFC Bank',
      })
      .expect(201);
    console.log('[TEST C11] Bank account add response:', addRes.status, addRes.body);
    
    expect(addRes.body.success).toBe(true);
    expect(addRes.body.account.id).toBeDefined();
    expect(addRes.body.account.is_default).toBe(true);
    
    // View bank accounts
    const listRes = await request(app)
      .get('/api/wallet/bank-accounts')
      .set('Cookie', cookies)
      .expect(200);
    
    expect(listRes.body.accounts).toHaveLength(1);
    expect(listRes.body.accounts[0].account_number).toBe('1234567890');
  });

  // Test 12: Max 5 bank accounts
  test('C12: Maximum 5 bank accounts per user', async () => {
    const user = await createTestUser({});
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    // Add 5 bank accounts
    for (let i = 1; i <= 5; i++) {
      await request(app)
        .post('/api/wallet/bank-accounts')
        .set('Cookie', cookies)
        .send({
          accountName: `Test User ${i}`,
          accountNumber: `123456789${i}`,
          ifsc: 'HDFC0001234',
          bankName: 'HDFC Bank',
        })
        .expect(201);
    }
    
    // 6th should fail
    const response = await request(app)
      .post('/api/wallet/bank-accounts')
      .set('Cookie', cookies)
      .send({
        accountName: 'Test User 6',
        accountNumber: '1234567896',
        ifsc: 'HDFC0001234',
        bankName: 'HDFC Bank',
      })
      .expect(400);
    
    expect(response.body.error).toContain('Maximum 5 bank accounts allowed');
  });

  // Test 13: Challenge expiry
  test('C13: Challenge expires after 5 minutes', async () => {
    const user = await createTestUser({});
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    const challengeRes = await request(app)
      .get('/api/wallet/challenge')
      .set('Cookie', cookies)
      .expect(200);
    
    const wallet = ethers.Wallet.createRandom();
    const message = challengeRes.body.message;
    const signature = await wallet.signMessage(message);
    
    // Manually manipulate timestamp to be > 5 min old
    const oldMessage = message.replace(/Timestamp: \d+/, `Timestamp: ${Date.now() - 6 * 60 * 1000}`);
    
    const bindRes = await request(app)
      .post('/api/wallet/bind')
      .set('Cookie', cookies)
      .send({
        walletAddress: wallet.address,
        signature,
        message: oldMessage,
      })
      .expect(400);
    
    expect(bindRes.body.code).toBe('CHALLENGE_EXPIRED');
  });

  // Test 14: Replay protection
  test('C14: Replay protection prevents reuse of challenge', async () => {
    const user = await createTestUser({});
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    const challengeRes = await request(app)
      .get('/api/wallet/challenge')
      .set('Cookie', cookies)
      .expect(200);
    
    const wallet = ethers.Wallet.createRandom();
    const message = challengeRes.body.message;
    const signature = await wallet.signMessage(message);
    
    // First bind - should succeed
    await request(app)
      .post('/api/wallet/bind')
      .set('Cookie', cookies)
      .send({
        walletAddress: wallet.address,
        signature,
        message,
      })
      .expect(200);
    
    // Second bind with same challenge - should fail
    const bindRes = await request(app)
      .post('/api/wallet/bind')
      .set('Cookie', cookies)
      .send({
        walletAddress: wallet.address,
        signature,
        message,
      })
      .expect(400);
    
    expect(bindRes.body.code).toBe('REPLAY_DETECTED');
  });
});

console.log('Workflow C tests loaded');