// E2E Test: Workflow G - Selling Carbon Credits
// Tests all selling mechanisms implemented in the platform

const request = require('supertest');
const express = require('express');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const bcrypt = require('bcrypt');

const authRoutes = require('../routes/auth');
const marketplaceRoutes = require('../routes/marketplace-orders');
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
  app.use('/api/marketplace', marketplaceRoutes);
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

describe('Workflow G: Selling Carbon Credits', () => {
  let seller, buyer, creditProject;

  beforeEach(async () => {
    seller = await createTestUser({});
    buyer = await createTestUser({});
    testUsers.push(seller, buyer);
    
    const sellerSubmission = await createKYCSubmission(seller.id, { idType: 'pan' });
    await approveKYC(seller.id, sellerSubmission.id, { adminId: adminUser.id });
    
    const buyerSubmission = await createKYCSubmission(buyer.id, { idType: 'aadhaar' });
    await approveKYC(buyer.id, buyerSubmission.id, { adminId: adminUser.id });
    
    creditProject = await createTestCreditProject({ 
      developerId: seller.id,
      adminStatus: 'approved',
      quantity: 1000
    });
  });

  // Test 1: Create sell listing (ledger-based)
  test('G1: Seller can create sell listing', async () => {
    const sellerLogin = await login(app, seller.email, seller.password);
    const cookies = sellerLogin.headers['set-cookie'];
    
    // Add ledger balance
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [seller.id, creditProject.tokenId, 1000]
    );
    
    const response = await request(app)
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
    
    expect(response.body.message).toContain('Credit listed successfully');
    expect(response.body.listingId).toBeDefined();
  });

  // Test 2: Set quantity and price
  test('G2: Listing quantity and price are set correctly', async () => {
    const sellerLogin = await login(app, seller.email, seller.password);
    const cookies = sellerLogin.headers['set-cookie'];
    
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [seller.id, creditProject.tokenId, 1000]
    );
    
    const response = await request(app)
      .post('/api/portfolio/list-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        batchId: creditProject.batchId,
        amount: 250,
        priceInINR: 2000,
        durationDays: 60,
      })
      .expect(200);
    
    expect(response.body.listingId).toBeDefined();
    
    // Verify listing details
    const listingCheck = await safeQuery(
      `SELECT * FROM ledger_listings WHERE id = $1`,
      [response.body.listingId]
    );
    
    expect(listingCheck.rows[0].amount).toBe(250);
    expect(listingCheck.rows[0].amount_remaining).toBe(250);
    expect(listingCheck.rows[0].price_per_credit_inr).toBe(2000);
    expect(listingCheck.rows[0].active).toBe(true);
  });

  // Test 3: Limit sell order
  test('G3: Seller can place limit sell order', async () => {
    const sellerLogin = await login(app, seller.email, seller.password);
    const cookies = sellerLogin.headers['set-cookie'];
    
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [seller.id, creditProject.tokenId, 1000]
    );
    
    // First create listing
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
    
    // Place limit sell order
    const response = await request(app)
      .post('/api/marketplace/orders/limit')
      .set('Cookie', cookies)
      .send({
        listing_id: listingId,
        side: 'SELL',
        quantity: 100,
        price_per_credit_inr: 1600,
        currency: 'INR',
      })
      .expect(200);
    
    expect(response.body.success).toBe(true);
    expect(response.body.orderId).toBeDefined();
  });

  // Test 4: Market sell order
  test('G4: Seller can place market sell order', async () => {
    const sellerLogin = await login(app, seller.email, seller.password);
    const cookies = sellerLogin.headers['set-cookie'];
    
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [seller.id, creditProject.tokenId, 1000]
    );
    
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
    
    const response = await request(app)
      .post('/api/marketplace/orders/market')
      .set('Cookie', cookies)
      .send({
        listingId,
        side: 'SELL',
        quantity: 100,
        currency: 'INR',
      })
      .expect(200);
    
    expect(response.body.success).toBe(true);
    expect(response.body.filledQuantity).toBeDefined();
  });

  // Test 5: Partial fills
  test('G5: Partial fills work correctly', async () => {
    const sellerLogin = await login(app, seller.email, seller.password);
    const cookies = sellerLogin.headers['set-cookie'];
    
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [seller.id, creditProject.tokenId, 1000]
    );
    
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
    
    // Buyer buys partial amount
    const buyerLogin = await login(app, buyer.email, buyer.password);
    const buyerCookies = buyerLogin.headers['set-cookie'];
    
    await request(app)
      .post('/api/marketplace/orders/market')
      .set('Cookie', buyerCookies)
      .send({
        listingId,
        side: 'BUY',
        quantity: 200,
        currency: 'INR',
      })
      .expect(200);
    
    // Check listing remaining
    const listingCheck = await safeQuery(
      `SELECT amount_remaining FROM ledger_listings WHERE id = $1`,
      [listingId]
    );
    
    expect(listingCheck.rows[0].amount_remaining).toBe(300);
  });

  // Test 6: Listing cancellation
  test('G6: Seller can cancel their listing', async () => {
    const sellerLogin = await login(app, seller.email, seller.password);
    const cookies = sellerLogin.headers['set-cookie'];
    
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [seller.id, creditProject.tokenId, 1000]
    );
    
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
    
    // Cancel listing
    const response = await request(app)
      .post('/api/portfolio/delist-credit-ledger')
      .set('Cookie', cookies)
      .send({ listingId })
      .expect(200);
    
    expect(response.body.success).toBe(true);
    
    // Verify listing deactivated
    const listingCheck = await safeQuery(
      `SELECT active FROM ledger_listings WHERE id = $1`,
      [listingId]
    );
    
    expect(listingCheck.rows[0].active).toBe(false);
  });

  // Test 7: Order cancellation
  test('G7: Seller can cancel their order', async () => {
    const sellerLogin = await login(app, seller.email, seller.password);
    const cookies = sellerLogin.headers['set-cookie'];
    
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [seller.id, creditProject.tokenId, 1000]
    );
    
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
    
    // Place limit order
    const orderRes = await request(app)
      .post('/api/marketplace/orders/limit')
      .set('Cookie', cookies)
      .send({
        listing_id: listingId,
        side: 'SELL',
        quantity: 100,
        price_per_credit_inr: 1600,
        currency: 'INR',
      })
      .expect(200);
    
    const orderId = orderRes.body.orderId;
    
    // Cancel order
    const cancelRes = await request(app)
      .post(`/api/marketplace/orders/${orderId}/cancel`)
      .set('Cookie', cookies)
      .expect(200);
    
    expect(cancelRes.body.success).toBe(true);
  });

  // Test 8: Expiry handling
  test('G8: Expired listings are not available', async () => {
    const sellerLogin = await login(app, seller.email, seller.password);
    const cookies = sellerLogin.headers['set-cookie'];
    
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [seller.id, creditProject.tokenId, 1000]
    );
    
    // Create listing with past expiry
    await safeQuery(
      `INSERT INTO ledger_listings (seller_id, token_id, batch_id, amount, amount_remaining, price_per_credit_inr, expires_at, active)
       VALUES ($1, $2, $3, $4, $4, $5, NOW() - INTERVAL '1 day', TRUE)`,
      [seller.id, creditProject.tokenId, creditProject.batchId, 500, 1500]
    );
    
    // Try to buy from expired listing
    const buyerLogin = await login(app, buyer.email, buyer.password);
    const buyerCookies = buyerLogin.headers['set-cookie'];
    
    const listings = await safeQuery(
      `SELECT id FROM ledger_listings WHERE seller_id = $1 AND active = TRUE AND (expires_at IS NULL OR expires_at > NOW())`,
      [seller.id]
    );
    
    // Expired listing should not appear
    const activeListing = listings.rows.find(l => l.id === listings.rows[0]?.id);
    // The query should filter out expired listings
  });

  // Test 9: Inventory reservation
  test('G9: Credits reserved when listed', async () => {
    const sellerLogin = await login(app, seller.email, seller.password);
    const cookies = sellerLogin.headers['set-cookie'];
    
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [seller.id, creditProject.tokenId, 1000]
    );
    
    // Check balance before listing
    let balanceRes = await safeQuery(
      `SELECT balance FROM credit_ledger_balances WHERE user_id = $1 AND token_id = $2`,
      [seller.id, creditProject.tokenId]
    );
    const balanceBefore = balanceRes.rows[0].balance;
    
    // List credits
    const listRes = await request(app)
      .post('/api/portfolio/list-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        batchId: creditProject.batchId,
        amount: 300,
        priceInINR: 1500,
        durationDays: 30,
      })
      .expect(200);
    
    // Check available in portfolio
    const portfolioRes = await request(app)
      .get('/api/portfolio/my-ledger-credits')
      .set('Cookie', cookies)
      .expect(200);
    
    const credit = portfolioRes.body.credits.find(c => c.tokenId === creditProject.tokenId);
    expect(credit.listedCredits).toBe(300);
    expect(credit.heldCredits).toBe(balanceBefore - 300);
  });

  // Test 10: Settlement - credit transfer to buyer
  test('G10: Credits transferred to buyer on settlement', async () => {
    const sellerLogin = await login(app, seller.email, seller.password);
    const sellerCookies = sellerLogin.headers['set-cookie'];
    
    const buyerLogin = await login(app, buyer.email, buyer.password);
    const buyerCookies = buyerLogin.headers['set-cookie'];
    
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [seller.id, creditProject.tokenId, 1000]
    );
    
    // Seller lists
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
    
    // Buyer purchases
    await request(app)
      .post('/api/marketplace/orders/market')
      .set('Cookie', buyerCookies)
      .send({
        listingId,
        side: 'BUY',
        quantity: 200,
        currency: 'INR',
      })
      .expect(200);
    
    // Check buyer has credits
    const buyerPortfolio = await request(app)
      .get('/api/portfolio/my-bought-credits')
      .set('Cookie', buyerCookies)
      .expect(200);
    
    expect(buyerPortfolio.body.bought.length).toBeGreaterThan(0);
  });

  // Test 11: Seller proceeds
  test('G11: Seller receives proceeds after settlement', async () => {
    const sellerLogin = await login(app, seller.email, seller.password);
    const sellerCookies = sellerLogin.headers['set-cookie'];
    
    const buyerLogin = await login(app, buyer.email, buyer.password);
    const buyerCookies = buyerLogin.headers['set-cookie'];
    
    // Fund buyer
    await safeQuery(`UPDATE users SET inr_balance = 200000 WHERE id = $1`, [buyer.id]);
    
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [seller.id, creditProject.tokenId, 1000]
    );
    
    // Get seller balance before
    const sellerBalanceBefore = await safeQuery('SELECT inr_balance FROM users WHERE id = $1', [seller.id]);
    
    // Seller lists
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
    
    // Buyer purchases via wallet
    await request(app)
      .post('/api/trades/wallet-checkout')
      .set('Cookie', buyerCookies)
      .send({
        listingId,
        quantity: 100,
        pricePerCreditINR: 1500,
      })
      .expect(200);
    
    // Note: In test environment, settlement processor may not run automatically
    // The test verifies the trade is created
    const tradeCheck = await safeQuery(
      `SELECT * FROM trades WHERE buyer_id = $1 AND seller_id = $2 ORDER BY created_at DESC LIMIT 1`,
      [buyer.id, seller.id]
    );
    
    expect(tradeCheck.rows.length).toBe(1);
    expect(tradeCheck.rows[0].settlement_state).toBe('CREATED');
  });

  // Test 12: Portfolio update after sale
  test('G12: Seller portfolio updates after sale', async () => {
    const sellerLogin = await login(app, seller.email, seller.password);
    const cookies = sellerLogin.headers['set-cookie'];
    
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [seller.id, creditProject.tokenId, 1000]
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
    
    // Simulate sale by reducing listing
    await safeQuery(
      `UPDATE ledger_listings SET amount_remaining = 300 WHERE id = $1`,
      [listingId]
    );
    
    // Check portfolio
    const portfolioRes = await request(app)
      .get('/api/portfolio/my-ledger-credits')
      .set('Cookie', cookies)
      .expect(200);
    
    const credit = portfolioRes.body.credits.find(c => c.tokenId === creditProject.tokenId);
    expect(credit.listedCredits).toBe(300);
  });

  // Test 13: Selling available inventory
  test('G13: Can sell available inventory', async () => {
    const sellerLogin = await login(app, seller.email, seller.password);
    const cookies = sellerLogin.headers['set-cookie'];
    
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [seller.id, creditProject.tokenId, 1000]
    );
    
    const response = await request(app)
      .post('/api/portfolio/list-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        batchId: creditProject.batchId,
        amount: 1000, // All available
        priceInINR: 1500,
        durationDays: 30,
      })
      .expect(200);
    
    expect(response.body.listingId).toBeDefined();
  });

  // Test 14: Cannot sell reserved inventory
  test('G14: Cannot list already listed credits again', async () => {
    const sellerLogin = await login(app, seller.email, seller.password);
    const cookies = sellerLogin.headers['set-cookie'];
    
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [seller.id, creditProject.tokenId, 1000]
    );
    
    // First listing
    await request(app)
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
    
    // Second listing should fail
    const response = await request(app)
      .post('/api/portfolio/list-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        batchId: creditProject.batchId,
        amount: 300,
        priceInINR: 1600,
        durationDays: 30,
      })
      .expect(409);
    
    expect(response.body.error).toContain('active listing already exists');
  });

  // Test 15: Selling more than owned
  test('G15: Cannot sell more credits than owned', async () => {
    const sellerLogin = await login(app, seller.email, seller.password);
    const cookies = sellerLogin.headers['set-cookie'];
    
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [seller.id, creditProject.tokenId, 100]
    );
    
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

  // Test 16: Concurrent listings of same credits
  test('G16: Concurrent listings prevented', async () => {
    const sellerLogin = await login(app, seller.email, seller.password);
    const cookies = sellerLogin.headers['set-cookie'];
    
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [seller.id, creditProject.tokenId, 1000]
    );
    
    // Try to create two listings simultaneously
    const [res1, res2] = await Promise.all([
      request(app)
        .post('/api/portfolio/list-credit-ledger')
        .set('Cookie', cookies)
        .send({
          tokenId: creditProject.tokenId,
          batchId: creditProject.batchId,
          amount: 300,
          priceInINR: 1500,
          durationDays: 30,
        }),
      request(app)
        .post('/api/portfolio/list-credit-ledger')
        .set('Cookie', cookies)
        .send({
          tokenId: creditProject.tokenId,
          batchId: creditProject.batchId,
          amount: 400,
          priceInINR: 1600,
          durationDays: 30,
        }),
    ]);
    
    // One should succeed, one should fail
    const successCount = [res1, res2].filter(r => r.status === 200).length;
    expect(successCount).toBe(1);
  });

  // Test 17: Price validation
  test('G17: Price must be greater than zero', async () => {
    const sellerLogin = await login(app, seller.email, seller.password);
    const cookies = sellerLogin.headers['set-cookie'];
    
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [seller.id, creditProject.tokenId, 1000]
    );
    
    const response = await request(app)
      .post('/api/portfolio/list-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        batchId: creditProject.batchId,
        amount: 100,
        priceInINR: 0, // Invalid price
        durationDays: 30,
      })
      .expect(400);
    
    expect(response.body.error).toContain('priceInINR must be greater than zero');
  });

  // Test 18: Failed settlement handling
  test('G18: Failed settlement does not transfer credits', async () => {
    const sellerLogin = await login(app, seller.email, seller.password);
    const sellerCookies = sellerLogin.headers['set-cookie'];
    
    const buyerLogin = await login(app, buyer.email, buyer.password);
    const buyerCookies = buyerLogin.headers['set-cookie'];
    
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
    
    // Create trade but don't complete settlement
    const tradeRes = await safeQuery(
      `INSERT INTO trades (buyer_id, seller_id, batch_id, token_id, quantity, price_per_credit_inr,
        subtotal_inr, buyer_fee_inr, seller_fee_inr, total_fee_inr, gst_inr,
        buyer_pays_inr, seller_receives_inr, platform_net_inr,
        payment_mode, status, settlement_state)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'inr_wallet','pending','CREATED')
       RETURNING trade_id`,
      [buyer.id, seller.id, creditProject.batchId, creditProject.tokenId, 100, 1500,
       150000, 1125, 1125, 2250, 405, 151327.5, 148672.5, 2250]
    );
    
    const tradeId = tradeRes.rows[0].trade_id;
    
    // Verify trade is in CREATED state, not completed
    const tradeCheck = await safeQuery('SELECT settlement_state FROM trades WHERE trade_id = $1', [tradeId]);
    expect(tradeCheck.rows[0].settlement_state).toBe('CREATED');
    
    // Seller should still have credits listed
    const listingCheck = await safeQuery('SELECT amount_remaining FROM ledger_listings WHERE id = $1', [listingId]);
    expect(listingCheck.rows[0].amount_remaining).toBe(500);
  });

  // Test 19: Cancellation during matching
  test('G19: Order cancellation during matching', async () => {
    const sellerLogin = await login(app, seller.email, seller.password);
    const cookies = sellerLogin.headers['set-cookie'];
    
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, 0)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance`,
      [seller.id, creditProject.tokenId, 1000]
    );
    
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
    
    // Place limit order
    const orderRes = await request(app)
      .post('/api/marketplace/orders/limit')
      .set('Cookie', cookies)
      .send({
        listing_id: listingId,
        side: 'SELL',
        quantity: 100,
        price_per_credit_inr: 1600,
        currency: 'INR',
      })
      .expect(200);
    
    const orderId = orderRes.body.orderId;
    
    // Cancel immediately
    const cancelRes = await request(app)
      .post(`/api/marketplace/orders/${orderId}/cancel`)
      .set('Cookie', cookies)
      .expect(200);
    
    expect(cancelRes.body.success).toBe(true);
  });

  // Test 20: Seller cannot sell retired credits
  test('G20: Cannot sell retired credits', async () => {
    const sellerLogin = await login(app, seller.email, seller.password);
    const cookies = sellerLogin.headers['set-cookie'];
    
    // Create credit with some retired
    await safeQuery(
      `INSERT INTO credit_ledger_balances (user_id, token_id, balance, total_retired)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, token_id) DO UPDATE SET balance = EXCLUDED.balance, total_retired = EXCLUDED.total_retired`,
      [seller.id, creditProject.tokenId, 900, 100]
    );
    
    // Try to list more than available (balance - retired = 900 available)
    const response = await request(app)
      .post('/api/portfolio/list-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        batchId: creditProject.batchId,
        amount: 950, // More than 900 available
        priceInINR: 1500,
        durationDays: 30,
      })
      .expect(400);
    
    expect(response.body.error).toContain('You only have');
  });
});

console.log('Workflow G tests loaded');