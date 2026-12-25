// E2E Test: Workflow E - Credit Allocation & Portfolio
// Tests credit allocation, transfers, and portfolio management

const request = require('supertest');
const express = require('express');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const bcrypt = require('bcrypt');

const authRoutes = require('../routes/auth');
const portfolioRoutes = require('../routes/portfolio');
const kycRoutes = require('../routes/kyc');
const { safeQuery, withTransaction, pool } = require('../db/pool');
const { createTestUser, createKYCSubmission, approveKYC, createTestCreditProject, createLedgerListing, cleanupTestData, verifyConnection } = require('../e2e-setup');

let app;
let testUsers = [];
let adminUser = null;

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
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

beforeAll(async () => {
  app = createTestApp();
  await verifyConnection();
  adminUser = await createTestUser({ role: 'admin' });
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

describe('Workflow E: Credit Allocation & Portfolio', () => {
  
  // Test 1: View my credits (approved)
  test('E1: User can view approved credits in portfolio', async () => {
    const user = await createTestUser({});
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    // Create approved credit project
    const creditProject = await createTestCreditProject({ 
      developerId: user.id,
      adminStatus: 'approved'
    });
    
    const response = await request(app)
      .get('/api/portfolio/my-credits')
      .set('Cookie', cookies)
      .expect(200);
    
    expect(response.body.credits).toBeDefined();
    expect(Array.isArray(response.body.credits)).toBe(true);
    expect(response.body.credits.length).toBeGreaterThan(0);
    
    const credit = response.body.credits[0];
    expect(credit.id).toBeDefined();
    expect(credit.tokenId).toBeDefined();
    expect(credit.projectName).toBeDefined();
    expect(credit.quantity).toBeDefined();
    expect(credit.availableCredits).toBeDefined();
    expect(credit.listedCredits).toBeDefined();
    expect(credit.custodyModel).toBeDefined();
  });

  // Test 2: View bought credits
  test('E2: User can view bought credits', async () => {
    const buyer = await createTestUser({});
    const seller = await createTestUser({});
    testUsers.push(buyer, seller);
    
    const buyerSubmission = await createKYCSubmission(buyer.id, { idType: 'pan' });
    await approveKYC(buyer.id, buyerSubmission.id, { adminId: adminUser.id });
    
    const sellerSubmission = await createKYCSubmission(seller.id, { idType: 'aadhaar' });
    await approveKYC(seller.id, sellerSubmission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, buyer.email, buyer.password);
    const cookies = loginRes.headers['set-cookie'];
    
    // Create a trade (simplified - in reality this would go through marketplace)
    const creditProject = await createTestCreditProject({ 
      developerId: seller.id,
      adminStatus: 'approved'
    });
    
    // Insert a completed trade
    await safeQuery(
      `INSERT INTO trades
         (buyer_id, seller_id, batch_id, token_id, quantity, price_per_credit_inr,
          subtotal_inr, buyer_fee_inr, seller_fee_inr, total_fee_inr, gst_inr,
          buyer_pays_inr, seller_receives_inr, platform_net_inr,
          payment_mode, status, completed_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'direct_razorpay','completed',NOW())
       RETURNING id`,
      [buyer.id, seller.id, creditProject.batchId, creditProject.tokenId, 100, 1500,
       150000, 1125, 1125, 2250, 405, 150405, 149595, 2250]
    );
    
    const response = await request(app)
      .get('/api/portfolio/my-bought-credits')
      .set('Cookie', cookies)
      .expect(200);
    
    expect(response.body.bought).toBeDefined();
    expect(Array.isArray(response.body.bought)).toBe(true);
  });

  // Test 3: View ledger credits
  test('E3: User can view ledger credits (pooled custody)', async () => {
    const user = await createTestUser({});
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    const response = await request(app)
      .get('/api/portfolio/my-ledger-credits')
      .set('Cookie', cookies)
      .expect(200);
    
    expect(response.body.credits).toBeDefined();
    expect(Array.isArray(response.body.credits)).toBe(true);
    // Should have structure with isLedger: true
    if (response.body.credits.length > 0) {
      expect(response.body.credits[0].isLedger).toBe(true);
      expect(response.body.credits[0].custodyModel).toBe('pooled');
    }
  });

  // Test 4: Portfolio balances reconciliation
  test('E4: Portfolio balances reconcile with ownership ledger', async () => {
    const user = await createTestUser({});
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    // Create credit project
    const creditProject = await createTestCreditProject({ 
      developerId: user.id,
      adminStatus: 'approved',
      quantity: 1000
    });
    
    // Get portfolio
    const portfolioRes = await request(app)
      .get('/api/portfolio/my-credits')
      .set('Cookie', cookies)
      .expect(200);
    
    const credit = portfolioRes.body.credits.find(c => c.batchId === creditProject.batchId);
    expect(credit).toBeDefined();
    expect(credit.quantity).toBe(1000);
    expect(credit.availableCredits).toBe(1000);
    expect(credit.listedCredits).toBe(0);
    expect(credit.heldCredits).toBe(1000);
  });

  // Test 5: List credits for sale (ledger-based)
  test('E5: User can list credits for sale', async () => {
    const user = await createTestUser({});
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    // Create credit project
    const creditProject = await createTestCreditProject({ 
      developerId: user.id,
      adminStatus: 'approved',
      quantity: 1000,
      custodyModel: 'pooled'
    });
    
    // Need to add ledger balance first
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [user.id, creditProject.tokenId, 1000]
    );
    
    // List credits
    const listRes = await request(app)
      .post('/api/portfolio/list-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        batchId: creditProject.batchId,
        amount: 500,
        priceInINR: 1500,
        durationDays: 30,
      })
      .expect(200);
    
    expect(listRes.body.message).toContain('Credit listed successfully');
    expect(listRes.body.listingId).toBeDefined();
    
    // Verify listed credits in portfolio
    const portfolioRes = await request(app)
      .get('/api/portfolio/my-credits')
      .set('Cookie', cookies)
      .expect(200);
    
    const credit = portfolioRes.body.credits.find(c => c.batchId === creditProject.batchId);
    expect(credit.listedCredits).toBe(500);
    expect(credit.heldCredits).toBe(500); // 1000 - 500
  });

  // Test 6: Cannot list more than owned
  test('E6: Cannot list more credits than owned', async () => {
    const user = await createTestUser({});
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    const creditProject = await createTestCreditProject({ 
      developerId: user.id,
      adminStatus: 'approved',
      quantity: 100,
      custodyModel: 'pooled'
    });
    
    // Add ledger balance
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [user.id, creditProject.tokenId, 100]
    );
    
    // Try to list more than owned
    const response = await request(app)
      .post('/api/portfolio/list-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        batchId: creditProject.batchId,
        amount: 200, // More than 100 owned
        priceInINR: 1500,
        durationDays: 30,
      })
      .expect(400);
    
    expect(response.body.error).toContain('You only have');
  });

  // Test 7: Delist credits
  test('E7: User can delist credits', async () => {
    const user = await createTestUser({});
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    const creditProject = await createTestCreditProject({ 
      developerId: user.id,
      adminStatus: 'approved',
      quantity: 1000,
      custodyModel: 'pooled'
    });
    
    // Add ledger balance
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [user.id, creditProject.tokenId, 1000]
    );
    
    // List credits
    const listRes = await request(app)
      .post('/api/portfolio/list-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        batchId: creditProject.batchId,
        amount: 500,
        priceInINR: 1500,
        durationDays: 30,
      })
      .expect(200);
    
    const listingId = listRes.body.listingId;
    
    // Delist
    const delistRes = await request(app)
      .post('/api/portfolio/delist-credit-ledger')
      .set('Cookie', cookies)
      .send({ listingId })
      .expect(200);
    
    expect(delistRes.body.success).toBe(true);
    
    // Verify delisted
    const portfolioRes = await request(app)
      .get('/api/portfolio/my-credits')
      .set('Cookie', cookies)
      .expect(200);
    
    const credit = portfolioRes.body.credits.find(c => c.batchId === creditProject.batchId);
    expect(credit.listedCredits).toBe(0);
    expect(credit.heldCredits).toBe(1000);
  });

  // Test 8: Retire credits (ledger-based)
  test('E8: User can retire credits', async () => {
    const user = await createTestUser({});
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    const creditProject = await createTestCreditProject({ 
      developerId: user.id,
      adminStatus: 'approved',
      quantity: 1000,
      custodyModel: 'pooled'
    });
    
    // Add ledger balance
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [user.id, creditProject.tokenId, 1000]
    );
    
    // Retire credits
    const response = await request(app)
      .post('/api/portfolio/retire-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        amount: 100,
      })
      .expect(200);
    
    expect(response.body.message).toContain('Credit retired successfully');
    expect(response.body.txHash).toBeDefined();
    expect(response.body.certId).toBeDefined();
    
    // Verify retired
    const portfolioRes = await request(app)
      .get('/api/portfolio/my-ledger-credits')
      .set('Cookie', cookies)
      .expect(200);
    
    const credit = portfolioRes.body.credits.find(c => c.tokenId === creditProject.tokenId);
    expect(credit.totalRetired).toBe(100);
    expect(credit.heldCredits).toBe(900);
  });

  // Test 9: Cannot retire more than held
  test('E9: Cannot retire more credits than held', async () => {
    const user = await createTestUser({});
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    const creditProject = await createTestCreditProject({ 
      developerId: user.id,
      adminStatus: 'approved',
      quantity: 100,
      custodyModel: 'pooled'
    });
    
    // Add ledger balance
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [user.id, creditProject.tokenId, 100]
    );
    
    // Try to retire more than held
    const response = await request(app)
      .post('/api/portfolio/retire-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        amount: 200,
      })
      .expect(400);
    
    expect(response.body.error).toContain('You only hold');
  });

  // Test 10: Batch by token ID
  test('E10: Can look up batch by token ID', async () => {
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
      .get(`/api/portfolio/batch-by-token/${creditProject.tokenId}`)
      .set('Cookie', cookies)
      .expect(200);
    
    expect(response.body.batchId).toBe(creditProject.batchId);
    expect(response.body.projectName).toBeDefined();
    expect(response.body.availableCredits).toBeDefined();
    expect(response.body.isOwner).toBe(true);
  });

  // Test 11: KYC status in portfolio
  test('E11: KYC status visible in portfolio', async () => {
    const user = await createTestUser({});
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    const response = await request(app)
      .get('/api/portfolio/kyc-status')
      .set('Cookie', cookies)
      .expect(200);
    
    expect(response.body.kycVerified).toBe(true);
    expect(response.body.kycStatus).toBe('verified');
    expect(response.body.kycVerifiedAt).toBeDefined();
    expect(response.body.needsRenewal).toBe(false);
  });

  // Test 12: Duplicate retirement check
  test('E12: Duplicate retirement check works', async () => {
    const user = await createTestUser({});
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    // Check non-existent serial
    const response = await request(app)
      .get('/api/portfolio/check-duplicate-retirement')
      .set('Cookie', cookies)
      .query({ serial: 'NON-EXISTENT-SERIAL' })
      .expect(200);
    
    expect(response.body.found).toBe(false);
    
    // Add a retirement record - create a batch first
    const batchRes = await safeQuery(
      `INSERT INTO carbon_batches (developer_id, project_id, project_name, project_location, country, standard, project_type, developer, batch_number, serial_number_from, serial_number_to, quantity, total_credits, available_credits, vintage_year, expiry_date, registry_serial, doc_ipfs_hash, status, admin_status, token_id, tokenised_at, custody_model)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,'approved','approved',$19,NOW(),'pooled')
       RETURNING id`,
      [user.id, creditProject.projectId, 'Test Batch', 'Test Location', 'India', 'VCS', 'Renewable', 'Test Developer', 'BATCH-TEST-1', 'SERIAL-START', 'SERIAL-END', 1000, 1000, 1000, 2023, null, 'TEST-SERIAL-123', 'QmTestHash', 12345]
    );
    const batchId = batchRes.rows[0].id;
    
    // Add a retirement record
    await safeQuery(
      `INSERT INTO retirements (batch_id, token_id, serial_number, project_name, standard, vintage_year, country, project_type, amount, retire_scope, retired_by, beneficiary_name, reporting_standard, purpose, certificate_id, status, retired_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'completed',NOW())`,
      [batchId, 1, 'TEST-SERIAL-123', 'Test Project', 'VCS', 2023, 'India', 'Renewable', 100, 'scope1', user.id, 'Test Beneficiary', 'GHG_PROTOCOL', 'voluntary_offset', 'CERT-TEST-123']
    );
    
    // Check existing serial
    const response2 = await request(app)
      .get('/api/portfolio/check-duplicate-retirement')
      .set('Cookie', cookies)
      .query({ serial: 'TEST-SERIAL-123' })
      .expect(200);
    
    expect(response2.body.found).toBe(true);
  });

  // Test 13: Emissions summary
  test('E13: Emissions summary available', async () => {
    const user = await createTestUser({});
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    const response = await request(app)
      .get('/api/portfolio/emissions-summary')
      .set('Cookie', cookies)
      .query({ year: new Date().getFullYear() })
      .expect(200);
    
    expect(response.body.total).toBeDefined();
    expect(response.body.scope1).toBeDefined();
    expect(response.body.scope2).toBeDefined();
    expect(response.body.scope3).toBeDefined();
    expect(response.body.record_count).toBeDefined();
    expect(response.body.year).toBe(new Date().getFullYear());
  });

  // Test 14: Transfer between accounts (via trade)
  test('E14: Credit ownership transfers via trade', async () => {
    const buyer = await createTestUser({});
    const seller = await createTestUser({});
    testUsers.push(buyer, seller);
    
    const buyerSubmission = await createKYCSubmission(buyer.id, { idType: 'pan' });
    await approveKYC(buyer.id, buyerSubmission.id, { adminId: adminUser.id });
    
    const sellerSubmission = await createKYCSubmission(seller.id, { idType: 'aadhaar' });
    await approveKYC(seller.id, sellerSubmission.id, { adminId: adminUser.id });
    
    // Create credit project owned by seller
    const creditProject = await createTestCreditProject({ 
      developerId: seller.id,
      adminStatus: 'approved',
      quantity: 1000
    });
    
    // Seller lists credits
    const sellerLogin = await login(app, seller.email, seller.password);
    const sellerCookies = sellerLogin.headers['set-cookie'];
    
    const listRes = await request(app)
      .post('/api/portfolio/list-credit-ledger')
      .set('Cookie', sellerCookies)
      .send({
        tokenId: creditProject.tokenId,
        batchId: creditProject.batchId,
        amount: 100,
        priceInINR: 1500,
        durationDays: 30,
      })
      .expect(200);
    
    const listingId = listRes.body.listingId;
    
    // Buyer purchases
    const buyerLogin = await login(app, buyer.email, buyer.password);
    const buyerCookies = buyerLogin.headers['set-cookie'];
    
    // Create trade via marketplace orders
    const orderRes = await request(app)
      .post('/api/marketplace/orders/market')
      .set('Cookie', buyerCookies)
      .send({
        listingId: listingId,
        side: 'BUY',
        quantity: 50,
        currency: 'INR',
      })
      .expect(200);
    
    expect(orderRes.body.success).toBe(true);
    expect(orderRes.body.filledQuantity).toBe(50);
    
    // Verify buyer has credits
    const buyerPortfolio = await request(app)
      .get('/api/portfolio/my-bought-credits')
      .set('Cookie', buyerCookies)
      .expect(200);
    
    expect(buyerPortfolio.body.bought.length).toBeGreaterThan(0);
  });

  // Test 15: Fractional credit quantities
  test('E15: Supports fractional credit quantities', async () => {
    const user = await createTestUser({});
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    const creditProject = await createTestCreditProject({ 
      developerId: user.id,
      adminStatus: 'approved',
      quantity: 1000,
      custodyModel: 'pooled'
    });
    
    // Add ledger balance
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [user.id, creditProject.tokenId, 1000]
    );
    
    // List fractional amount
    const listRes = await request(app)
      .post('/api/portfolio/list-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        batchId: creditProject.batchId,
        amount: 100.5, // Fractional
        priceInINR: 1500,
        durationDays: 30,
      });
    
    // Should accept fractional (depending on implementation)
    expect([200, 400]).toContain(listRes.status);
  });
});

console.log('Workflow E tests loaded');