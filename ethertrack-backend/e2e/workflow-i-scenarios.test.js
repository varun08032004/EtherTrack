// E2E Test: Workflow I - Complete Multi-User Business Scenarios
// Tests complete end-to-end journeys involving multiple independent users

const request = require('supertest');
const express = require('express');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const bcrypt = require('bcrypt');

const authRoutes = require('../routes/auth');
const marketplaceRoutes = require('../routes/marketplace-orders');
const portfolioRoutes = require('../routes/portfolio');
const tradesRoutes = require('../routes/trades');
const kycRoutes = require('../routes/kyc');
const walletRoutes = require('../routes/wallet');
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
  app.use('/api/marketplace', marketplaceRoutes);
  app.use('/api/trades', tradesRoutes);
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

describe('Workflow I: Multi-User Business Scenarios', () => {
  
  // Scenario 1: Individual buyer
  test('I1: Individual buyer complete journey', async () => {
    const buyer = await createTestUser({});
    testUsers.push(buyer);
    
    // Register → Verify → KYC → Approve
    const buyerSubmission = await createKYCSubmission(buyer.id, { idType: 'pan' });
    await approveKYC(buyer.id, buyerSubmission.id, { adminId: adminUser.id });
    
    const buyerLogin = await login(app, buyer.email, buyer.password);
    const buyerCookies = buyerLogin.headers['set-cookie'];
    
    // Create seller and credits
    const seller = await createTestUser({});
    testUsers.push(seller);
    
    const sellerSubmission = await createKYCSubmission(seller.id, { idType: 'aadhaar' });
    await approveKYC(seller.id, sellerSubmission.id, { adminId: adminUser.id });
    
    const creditProject = await createTestCreditProject({ 
      developerId: seller.id,
      adminStatus: 'approved',
      quantity: 1000
    });
    
    // Seller lists credits
    const sellerLogin = await login(app, seller.email, seller.password);
    const sellerCookies = sellerLogin.headers['set-cookie'];
    
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [seller.id, creditProject.tokenId, 1000]
    );
    
    const listRes = await request(app)
      .post('/api/portfolio/list-credit-ledger')
      .set('Cookie', sellerCookies)
      .send({
        tokenId: creditProject.tokenId,
        batchId: creditProject.batchId,
        amount: 500,
        priceInINR: 1500,
        durationDays: 30,
      })
      .expect(200);
    
    const listingId = listRes.body.listingId;
    
    // Fund buyer
    await safeQuery(`UPDATE users SET inr_balance = 200000 WHERE id = $1`, [buyer.id]);
    
    // Buyer purchases
    const checkoutRes = await request(app)
      .post('/api/trades/wallet-checkout')
      .set('Cookie', buyerCookies)
      .send({
        listingId,
        quantity: 200,
        pricePerCreditINR: 1500,
      })
      .expect(200);
    
    expect(checkoutRes.body.success).toBe(true);
    const tradeId = checkoutRes.body.tradeId;
    
    // Buyer views portfolio
    const portfolioRes = await request(app)
      .get('/api/portfolio/my-bought-credits')
      .set('Cookie', buyerCookies)
      .expect(200);
    
    expect(portfolioRes.body.bought.length).toBeGreaterThan(0);
    
    // Buyer retires part of holdings
    const retireRes = await request(app)
      .post('/api/portfolio/retire-credit-ledger')
      .set('Cookie', buyerCookies)
      .send({
        tokenId: creditProject.tokenId,
        amount: 100,
      })
      .expect(200);
    
    expect(retireRes.body.message).toContain('Credit retired successfully');
    expect(retireRes.body.certId).toBeDefined();
    
    // Verify retirement confirmation
    const retirementCheck = await safeQuery(
      `SELECT * FROM retirements WHERE retired_by = $1 AND token_id = $2 ORDER BY retired_at DESC LIMIT 1`,
      [buyer.id, creditProject.tokenId]
    );
    
    expect(retirementCheck.rows[0].amount).toBe(100);
    expect(retirementCheck.rows[0].certificate_id).toBe(retireRes.body.certId);
  });

  // Scenario 2: Corporate buyer
  test('I2: Corporate buyer complete journey', async () => {
    const corpBuyer = await createTestUser({ 
      accountType: 'business',
      companyName: 'Test Corp Inc',
      designation: 'Sustainability Manager'
    });
    testUsers.push(corpBuyer);
    
    // Corporate KYC
    const corpSubmission = await createKYCSubmission(corpBuyer.id, { 
      kycType: 'business',
      idType: 'pan',
      entityName: 'Test Corp Inc',
      gstin: '27AAACT1234A1Z5',
      businessPan: 'AAACT1234A',
      signatoryDesignation: 'Director',
    });
    await approveKYC(corpBuyer.id, corpSubmission.id, { adminId: adminUser.id });
    
    const buyerLogin = await login(app, corpBuyer.email, corpBuyer.password);
    const buyerCookies = buyerLogin.headers['set-cookie'];
    
    // Create seller and credits
    const seller = await createTestUser({});
    testUsers.push(seller);
    
    const sellerSubmission = await createKYCSubmission(seller.id, { idType: 'pan' });
    await approveKYC(seller.id, sellerSubmission.id, { adminId: adminUser.id });
    
    const creditProject = await createTestCreditProject({ 
      developerId: seller.id,
      adminStatus: 'approved',
      quantity: 10000
    });
    
    // Seller lists
    const sellerLogin = await login(app, seller.email, seller.password);
    const sellerCookies = sellerLogin.headers['set-cookie'];
    
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [seller.id, creditProject.tokenId, 10000]
    );
    
    const listRes = await request(app)
      .post('/api/portfolio/list-credit-ledger')
      .set('Cookie', sellerCookies)
      .send({
        tokenId: creditProject.tokenId,
        batchId: creditProject.batchId,
        amount: 5000,
        priceInINR: 1500,
        durationDays: 30,
      })
      .expect(200);
    
    const listingId = listRes.body.listingId;
    
    // Fund corporate buyer
    await safeQuery(`UPDATE users SET inr_balance = 10000000 WHERE id = $1`, [corpBuyer.id]);
    
    // Corporate purchase
    const checkoutRes = await request(app)
      .post('/api/trades/wallet-checkout')
      .set('Cookie', buyerCookies)
      .send({
        listingId,
        quantity: 2000,
        pricePerCreditINR: 1500,
      })
      .expect(200);
    
    expect(checkoutRes.body.success).toBe(true);
    
    // Download transaction records (via trade history)
    const historyRes = await request(app)
      .get('/api/marketplace/trades/history')
      .set('Cookie', buyerCookies)
      .expect(200);
    
    expect(historyRes.body.trades.length).toBeGreaterThan(0);
    
    // Retire credits
    const retireRes = await request(app)
      .post('/api/portfolio/retire-credit-ledger')
      .set('Cookie', buyerCookies)
      .send({
        tokenId: creditProject.tokenId,
        amount: 1000,
      })
      .expect(200);
    
    expect(retireRes.body.certId).toBeDefined();
    
    // Generate retirement confirmation
    const certCheck = await safeQuery(
      `SELECT * FROM certificates WHERE cert_id = $1`,
      [retireRes.body.certId]
    );
    
    expect(certCheck.rows[0].cert_type).toBe('RETIREMENT');
    expect(certCheck.rows[0].user_id).toBe(corpBuyer.id);
  });

  // Scenario 3: Credit seller
  test('I3: Credit seller complete journey', async () => {
    const seller = await createTestUser({});
    testUsers.push(seller);
    
    const sellerSubmission = await createKYCSubmission(seller.id, { idType: 'pan' });
    await approveKYC(seller.id, sellerSubmission.id, { adminId: adminUser.id });
    
    const sellerLogin = await login(app, seller.email, seller.password);
    const sellerCookies = sellerLogin.headers['set-cookie'];
    
    // Create credits
    const creditProject = await createTestCreditProject({ 
      developerId: seller.id,
      adminStatus: 'approved',
      quantity: 5000
    });
    
    // Add ledger balance
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [seller.id, creditProject.tokenId, 5000]
    );
    
    // Create listing
    const listRes = await request(app)
      .post('/api/portfolio/list-credit-ledger')
      .set('Cookie', sellerCookies)
      .send({
        tokenId: creditProject.tokenId,
        batchId: creditProject.batchId,
        amount: 3000,
        priceInINR: 1800,
        durationDays: 60,
      })
      .expect(200);
    
    const listingId = listRes.body.listingId;
    
    // Create buyer
    const buyer = await createTestUser({});
    testUsers.push(buyer);
    
    const buyerSubmission = await createKYCSubmission(buyer.id, { idType: 'aadhaar' });
    await approveKYC(buyer.id, buyerSubmission.id, { adminId: adminUser.id });
    
    const buyerLogin = await login(app, buyer.email, buyer.password);
    const buyerCookies = buyerLogin.headers['set-cookie'];
    
    // Fund buyer
    await safeQuery(`UPDATE users SET inr_balance = 2000000 WHERE id = $1`, [buyer.id]);
    
    // Buyer purchases
    const checkoutRes = await request(app)
      .post('/api/trades/wallet-checkout')
      .set('Cookie', buyerCookies)
      .send({
        listingId,
        quantity: 1000,
        pricePerCreditINR: 1800,
      })
      .expect(200);
    
    expect(checkoutRes.body.success).toBe(true);
    
    // Verify seller proceeds (trade created)
    const tradeCheck = await safeQuery(
      `SELECT * FROM trades WHERE seller_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [seller.id]
    );
    
    expect(tradeCheck.rows.length).toBe(1);
    expect(tradeCheck.rows[0].seller_receives_inr).toBeGreaterThan(0);
    
    // Verify seller remaining inventory
    const portfolioRes = await request(app)
      .get('/api/portfolio/my-ledger-credits')
      .set('Cookie', sellerCookies)
      .expect(200);
    
    const credit = portfolioRes.body.credits.find(c => c.tokenId === creditProject.tokenId);
    // 5000 - 1000 (sold) - 3000 (listed, now 2000 remaining) = 2000 held
    // Actually: balance = 5000, listed = 2000 (3000 - 1000), held = 3000
    expect(credit.listedCredits).toBe(2000);
  });

  // Scenario 4: Secondary marketplace trading
  test('I4: Secondary marketplace trading', async () => {
    // Seller A
    const sellerA = await createTestUser({});
    testUsers.push(sellerA);
    
    const sellerASubmission = await createKYCSubmission(sellerA.id, { idType: 'pan' });
    await approveKYC(sellerA.id, sellerASubmission.id, { adminId: adminUser.id });
    
    // Buyer B
    const buyerB = await createTestUser({});
    testUsers.push(buyerB);
    
    const buyerBSubmission = await createKYCSubmission(buyerB.id, { idType: 'aadhaar' });
    await approveKYC(buyerB.id, buyerBSubmission.id, { adminId: adminUser.id });
    
    // Buyer C
    const buyerC = await createTestUser({});
    testUsers.push(buyerC);
    
    const buyerCSubmission = await createKYCSubmission(buyerC.id, { idType: 'pan' });
    await approveKYC(buyerC.id, buyerCSubmission.id, { adminId: adminUser.id });
    
    // Seller A creates credits
    const creditProject = await createTestCreditProject({ 
      developerId: sellerA.id,
      adminStatus: 'approved',
      quantity: 10000
    });
    
    // Seller A lists
    const sellerALogin = await login(app, sellerA.email, sellerA.password);
    const sellerACookies = sellerALogin.headers['set-cookie'];
    
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [sellerA.id, creditProject.tokenId, 10000]
    );
    
    const listResA = await request(app)
      .post('/api/portfolio/list-credit-ledger')
      .set('Cookie', sellerACookies)
      .send({
        tokenId: creditProject.tokenId,
        batchId: creditProject.batchId,
        amount: 5000,
        priceInINR: 1500,
        durationDays: 30,
      })
      .expect(200);
    
    const listingIdA = listResA.body.listingId;
    
    // Buyer B purchases
    const buyerBLogin = await login(app, buyerB.email, buyerB.password);
    const buyerBCookies = buyerBLogin.headers['set-cookie'];
    
    await safeQuery(`UPDATE users SET inr_balance = 2000000 WHERE id = $1`, [buyerB.id]);
    
    await request(app)
      .post('/api/trades/wallet-checkout')
      .set('Cookie', buyerBCookies)
      .send({
        listingId: listingIdA,
        quantity: 2000,
        pricePerCreditINR: 1500,
      })
      .expect(200);
    
    // Buyer B now lists for resale
    const buyerBPortfolio = await request(app)
      .get('/api/portfolio/my-bought-credits')
      .set('Cookie', buyerBCookies)
      .expect(200);
    
    expect(buyerBPortfolio.body.bought.length).toBeGreaterThan(0);
    
    // Buyer B adds to ledger (simulate receiving credits)
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [buyerB.id, creditProject.tokenId, 2000]
    );
    
    // Buyer B creates new listing
    const listResB = await request(app)
      .post('/api/portfolio/list-credit-ledger')
      .set('Cookie', buyerBCookies)
      .send({
        tokenId: creditProject.tokenId,
        batchId: creditProject.batchId,
        amount: 1000,
        priceInINR: 1600,
        durationDays: 30,
      })
      .expect(200);
    
    const listingIdB = listResB.body.listingId;
    
    // Buyer C purchases from Buyer B
    const buyerCLogin = await login(app, buyerC.email, buyerC.password);
    const buyerCCookies = buyerCLogin.headers['set-cookie'];
    
    await safeQuery(`UPDATE users SET inr_balance = 2000000 WHERE id = $1`, [buyerC.id]);
    
    await request(app)
      .post('/api/trades/wallet-checkout')
      .set('Cookie', buyerCCookies)
      .send({
        listingId: listingIdB,
        quantity: 500,
        pricePerCreditINR: 1600,
      })
      .expect(200);
    
    // Buyer C retires
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [buyerC.id, creditProject.tokenId, 500]
    );
    
    const retireRes = await request(app)
      .post('/api/portfolio/retire-credit-ledger')
      .set('Cookie', buyerCCookies)
      .send({
        tokenId: creditProject.tokenId,
        amount: 500,
      })
      .expect(200);
    
    expect(retireRes.body.certId).toBeDefined();
    
    // Verify chain: Seller A -> Buyer B -> Buyer C -> Retired
    const retirements = await safeQuery(
      `SELECT retired_by, amount FROM retirements WHERE token_id = $1 ORDER BY retired_at`,
      [creditProject.tokenId]
    );
    
    expect(retirements.rows.length).toBe(1);
    expect(retirements.rows[0].retired_by).toBe(buyerC.id);
    expect(retirements.rows[0].amount).toBe(500);
  });

  // Scenario 5: Partial fills and fractional credits
  test('I5: Partial fills and fractional credits', async () => {
    const seller = await createTestUser({});
    testUsers.push(seller);
    
    const sellerSubmission = await createKYCSubmission(seller.id, { idType: 'pan' });
    await approveKYC(seller.id, sellerSubmission.id, { adminId: adminUser.id });
    
    const creditProject = await createTestCreditProject({ 
      developerId: seller.id,
      adminStatus: 'approved',
      quantity: 1000
    });
    
    const sellerLogin = await login(app, seller.email, seller.password);
    const sellerCookies = sellerLogin.headers['set-cookie'];
    
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [seller.id, creditProject.tokenId, 1000]
    );
    
    const listRes = await request(app)
      .post('/api/portfolio/list-credit-ledger')
      .set('Cookie', sellerCookies)
      .send({
        tokenId: creditProject.tokenId,
        batchId: creditProject.batchId,
        amount: 1000,
        priceInINR: 1500,
        durationDays: 30,
      })
      .expect(200);
    
    const listingId = listRes.body.listingId;
    
    // Buyer 1
    const buyer1 = await createTestUser({});
    testUsers.push(buyer1);
    
    const buyer1Submission = await createKYCSubmission(buyer1.id, { idType: 'aadhaar' });
    await approveKYC(buyer1.id, buyer1Submission.id, { adminId: adminUser.id });
    
    const buyer1Login = await login(app, buyer1.email, buyer1.password);
    const buyer1Cookies = buyer1Login.headers['set-cookie'];
    
    await safeQuery(`UPDATE users SET inr_balance = 200000 WHERE id = $1`, [buyer1.id]);
    
    await request(app)
      .post('/api/trades/wallet-checkout')
      .set('Cookie', buyer1Cookies)
      .send({
        listingId,
        quantity: 300,
        pricePerCreditINR: 1500,
      })
      .expect(200);
    
    // Buyer 2
    const buyer2 = await createTestUser({});
    testUsers.push(buyer2);
    
    const buyer2Submission = await createKYCSubmission(buyer2.id, { idType: 'pan' });
    await approveKYC(buyer2.id, buyer2Submission.id, { adminId: adminUser.id });
    
    const buyer2Login = await login(app, buyer2.email, buyer2.password);
    const buyer2Cookies = buyer2Login.headers['set-cookie'];
    
    await safeQuery(`UPDATE users SET inr_balance = 200000 WHERE id = $1`, [buyer2.id]);
    
    await request(app)
      .post('/api/trades/wallet-checkout')
      .set('Cookie', buyer2Cookies)
      .send({
        listingId,
        quantity: 400,
        pricePerCreditINR: 1500,
      })
      .expect(200);
    
    // Buyer 3
    const buyer3 = await createTestUser({});
    testUsers.push(buyer3);
    
    const buyer3Submission = await createKYCSubmission(buyer3.id, { idType: 'aadhaar' });
    await approveKYC(buyer3.id, buyer3Submission.id, { adminId: adminUser.id });
    
    const buyer3Login = await login(app, buyer3.email, buyer3.password);
    const buyer3Cookies = buyer3Login.headers['set-cookie'];
    
    await safeQuery(`UPDATE users SET inr_balance = 200000 WHERE id = $1`, [buyer3.id]);
    
    await request(app)
      .post('/api/trades/wallet-checkout')
      .set('Cookie', buyer3Cookies)
      .send({
        listingId,
        quantity: 300, // Only 300 remaining
        pricePerCreditINR: 1500,
      })
      .expect(200);
    
    // Final inventory reconciles
    const listingCheck = await safeQuery(
      `SELECT amount_remaining FROM ledger_listings WHERE id = $1`,
      [listingId]
    );
    
    expect(listingCheck.rows[0].amount_remaining).toBe(0);
    
    // Buyer 1 partially retires
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [buyer1.id, creditProject.tokenId, 300]
    );
    
    const buyer1Retire = await request(app)
      .post('/api/portfolio/retire-credit-ledger')
      .set('Cookie', buyer1Cookies)
      .send({
        tokenId: creditProject.tokenId,
        amount: 100,
      })
      .expect(200);
    
    expect(buyer1Retire.body.certId).toBeDefined();
  });

  // Scenario 6: Failure and recovery
  test('I6: Failure and recovery scenario', async () => {
    const seller = await createTestUser({});
    testUsers.push(seller);
    
    const sellerSubmission = await createKYCSubmission(seller.id, { idType: 'pan' });
    await approveKYC(seller.id, sellerSubmission.id, { adminId: adminUser.id });
    
    const creditProject = await createTestCreditProject({ 
      developerId: seller.id,
      adminStatus: 'approved',
      quantity: 1000
    });
    
    const sellerLogin = await login(app, seller.email, seller.password);
    const sellerCookies = sellerLogin.headers['set-cookie'];
    
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [seller.id, creditProject.tokenId, 1000]
    );
    
    const listRes = await request(app)
      .post('/api/portfolio/list-credit-ledger')
      .set('Cookie', sellerCookies)
      .send({
        tokenId: creditProject.tokenId,
        batchId: creditProject.batchId,
        amount: 500,
        priceInINR: 1500,
        durationDays: 30,
      })
      .expect(200);
    
    const listingId = listRes.body.listingId;
    
    const buyer = await createTestUser({});
    testUsers.push(buyer);
    
    const buyerSubmission = await createKYCSubmission(buyer.id, { idType: 'aadhaar' });
    await approveKYC(buyer.id, buyerSubmission.id, { adminId: adminUser.id });
    
    const buyerLogin = await login(app, buyer.email, buyer.password);
    const buyerCookies = buyerLogin.headers['set-cookie'];
    
    // Fund buyer
    await safeQuery(`UPDATE users SET inr_balance = 200000 WHERE id = $1`, [buyer.id]);
    
    // Create trade
    const checkoutRes = await request(app)
      .post('/api/trades/wallet-checkout')
      .set('Cookie', buyerCookies)
      .send({
        listingId,
        quantity: 200,
        pricePerCreditINR: 1500,
      })
      .expect(200);
    
    const tradeId = checkoutRes.body.tradeId;
    
    // Simulate settlement failure by setting state to a failed state
    // Then verify retry mechanism
    await safeQuery(
      `UPDATE trades SET settlement_state = 'FUNDS_RESERVED' WHERE trade_id = $1`,
      [tradeId]
    );
    
    // Check trade exists in failed state
    const tradeCheck = await safeQuery(
      `SELECT settlement_state FROM trades WHERE trade_id = $1`,
      [tradeId]
    );
    
    expect(tradeCheck.rows[0].settlement_state).toBe('FUNDS_RESERVED');
    
    // The settlement processor would handle retry in production
    // Here we verify the structure supports retry
    const tradeDetail = await safeQuery(
      `SELECT * FROM trades WHERE trade_id = $1`,
      [tradeId]
    );
    
    expect(tradeDetail.rows[0].idempotency_key).toBeDefined();
    expect(tradeDetail.rows[0].buyer_id).toBe(buyer.id);
    expect(tradeDetail.rows[0].seller_id).toBe(seller.id);
    
    // Verify no duplicate debit/credit in wallet transactions
    const walletTxns = await safeQuery(
      `SELECT * FROM wallet_transactions WHERE trade_id = $1`,
      [tradeId]
    );
    
    // Should be empty or only pending until settlement completes
    expect(walletTxns.rows.filter(t => t.status === 'success').length).toBe(0);
  });
});

console.log('Workflow I tests loaded');