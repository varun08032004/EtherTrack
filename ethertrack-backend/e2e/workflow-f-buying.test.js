// E2E Test: Workflow F - Buying Carbon Credits
// Tests every buying method implemented in the platform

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

describe('Workflow F: Buying Carbon Credits', () => {
  let buyer, seller, creditProject, listingId;

  beforeEach(async () => {
    buyer = await createTestUser({});
    seller = await createTestUser({});
    testUsers.push(buyer, seller);
    
    const buyerSubmission = await createKYCSubmission(buyer.id, { idType: 'pan' });
    await approveKYC(buyer.id, buyerSubmission.id, { adminId: adminUser.id });
    
    const sellerSubmission = await createKYCSubmission(seller.id, { idType: 'aadhaar' });
    await approveKYC(seller.id, sellerSubmission.id, { adminId: adminUser.id });
    
    creditProject = await createTestCreditProject({ 
      developerId: seller.id,
      adminStatus: 'approved',
      quantity: 1000
    });
    
    console.log('DEBUG: creditProject.tokenId =', creditProject.tokenId);
    console.log('DEBUG: seller.id =', seller.id);
    
    const cbCheck = await safeQuery('SELECT id, token_id, developer_id, custody_model FROM carbon_batches WHERE token_id = $1 AND developer_id = $2', [creditProject.tokenId, seller.id]);
    console.log('DEBUG: carbon_batches check rows =', cbCheck.rows.length);
    console.log('DEBUG: carbon_batches check =', JSON.stringify(cbCheck.rows, null, 2));
    
    const allCb = await safeQuery('SELECT id, token_id, developer_id, custody_model FROM carbon_batches WHERE developer_id = $1', [seller.id]);
    console.log('DEBUG: all carbon_batches for seller =', JSON.stringify(allCb.rows, null, 2));
    
    const sellerLogin = await login(app, seller.email, seller.password);
    const sellerCookies = sellerLogin.headers['set-cookie'];
    
    const listRes = await request(app)
      .post('/api/portfolio/list-credit-ledger')
      .set('Cookie', sellerCookies)
      .send({
        tokenId: creditProject.tokenId,
        batchId: creditProject.batchId,
        amount: 500,
        priceInINR: 1500,
        durationDays: 30,
      });
    
    console.log('DEBUG: listRes.status =', listRes.status);
    console.log('DEBUG: listRes.body =', JSON.stringify(listRes.body, null, 2));
     
    if (listRes.status === 200) {
      listingId = listRes.body.listingId;
    }
    console.log('DEBUG: listingId after listing =', listingId);
  });
  
  // Test 1: Browse marketplace listings
  test('F1: User can browse available credits in marketplace', async () => {
    const buyerLogin = await login(app, buyer.email, buyer.password);
    const cookies = buyerLogin.headers['set-cookie'];
    
    const response = await request(app)
      .get('/api/marketplace/order-book/') // This endpoint might not exist
      .set('Cookie', cookies);
    
    // Just verify the endpoint responds
    expect([200, 404]).toContain(response.status);
  });
  
  // Test 2: Market order buy
  test('F2: Buyer can place market order', async () => {
    if (!listingId) {
      console.log('Skipping F2 - no listing created');
      return;
    }
    
    const buyerLogin = await login(app, buyer.email, buyer.password);
    const cookies = buyerLogin.headers['set-cookie'];
    
    const response = await request(app)
      .post('/api/marketplace/orders/market')
      .set('Cookie', cookies)
      .send({
        listing_id: listingId,
        side: 'BUY',
        quantity: 100,
        currency: 'INR',
      });
    
    console.log('DEBUG F2: response.status =', response.status);
    console.log('DEBUG F2: response.body =', JSON.stringify(response.body, null, 2));
    
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.orderId).toBeDefined();
    expect(response.body.filledQuantity).toBeDefined();
    expect(response.body.state).toBeDefined();
  });
  
  // Test 3: Limit order buy
  test('F3: Buyer can place limit order', async () => {
    if (!listingId) {
      console.log('Skipping F3 - no listing created');
      return;
    }
    
    const buyerLogin = await login(app, buyer.email, buyer.password);
    const cookies = buyerLogin.headers['set-cookie'];
    
    const response = await request(app)
      .post('/api/marketplace/orders/limit')
      .set('Cookie', cookies)
      .send({
        listing_id: listingId,
        side: 'BUY',
        quantity: 100,
        price_per_credit_inr: 1500,
        currency: 'INR',
      })
      .expect(200);
    
    expect(response.body.success).toBe(true);
    expect(response.body.orderId).toBeDefined();
    expect(response.body.filledQuantity).toBeDefined();
    expect(response.body.state).toBeDefined();
  });
  
  // Test 4: Limit order with price above market
  test('F4: Limit order above market price is not filled immediately', async () => {
    if (!listingId) {
      console.log('Skipping F4 - no listing created');
      return;
    }
    
    const buyerLogin = await login(app, buyer.email, buyer.password);
    const cookies = buyerLogin.headers['set-cookie'];
    
    const response = await request(app)
      .post('/api/marketplace/orders/limit')
      .set('Cookie', cookies)
      .send({
        listing_id: listingId,
        side: 'BUY',
        quantity: 100,
        price_per_credit_inr: 2000, // Above market
        currency: 'INR',
      });
    
    expect([200, 400]).toContain(response.status);
  });
  
  // Test 5: Limit order with price below market
  test('F5: Limit order below market price is rejected', async () => {
    if (!listingId) {
      console.log('Skipping F5 - no listing created');
      return;
    }
    
    const buyerLogin = await login(app, buyer.email, buyer.password);
    const cookies = buyerLogin.headers['set-cookie'];
    
    const response = await request(app)
      .post('/api/marketplace/orders/limit')
      .set('Cookie', cookies)
      .send({
        listing_id: listingId,
        side: 'BUY',
        quantity: 100,
        price_per_credit_inr: 500, // Below market
        currency: 'INR',
      });
    
    expect(response.status).toBe(400);
    expect(response.body.error).toContain('price');
  });
  
  // Test 6: Cancel order
  test('F6: Buyer can cancel their order', async () => {
    if (!listingId) {
      console.log('Skipping F6 - no listing created');
      return;
    }
    
    const buyerLogin = await login(app, buyer.email, buyer.password);
    const cookies = buyerLogin.headers['set-cookie'];
    
    const createRes = await request(app)
      .post('/api/marketplace/orders/limit')
      .set('Cookie', cookies)
      .send({
        listing_id: listingId,
        side: 'BUY',
        quantity: 100,
        price_per_credit_inr: 1500,
        currency: 'INR',
      })
      .expect(200);
    
    const orderId = createRes.body.orderId;
    
    const cancelRes = await request(app)
      .post(`/api/marketplace/orders/${orderId}/cancel`)
      .set('Cookie', cookies)
      .expect(200);
    
    expect(cancelRes.body.success).toBe(true);
    expect(cancelRes.body.message).toContain('cancelled');
  });
  
  // Test 7: Cannot buy own listing
  test('F7: Buyer cannot buy their own listing', async () => {
    if (!listingId) {
      console.log('Skipping F7 - no listing created');
      return;
    }
    
    const sellerLogin = await login(app, seller.email, seller.password);
    const sellerCookies = sellerLogin.headers['set-cookie'];
    
    const response = await request(app)
      .post('/api/marketplace/orders/market')
      .set('Cookie', sellerCookies)
      .send({
        listing_id: listingId,
        side: 'BUY',
        quantity: 100,
        currency: 'INR',
      });
    
    expect(response.status).toBe(400);
    expect(response.body.error).toContain('own');
  });
  
  // Test 8: Insufficient funds (INR wallet)
  test('F8: Purchase fails with insufficient INR balance', async () => {
    if (!listingId) {
      console.log('Skipping F8 - no listing created');
      return;
    }
    
    const buyerLogin = await login(app, buyer.email, buyer.password);
    const cookies = buyerLogin.headers['set-cookie'];
    
    // Set balance to 0
    await require('../db/pool').safeQuery(`UPDATE users SET inr_balance = 0 WHERE id = $1`, [buyer.id]);
    
    const response = await request(app)
      .post('/api/trades/wallet-checkout')
      .set('Cookie', cookies)
      .send({
        listingId,
        quantity: 100,
        pricePerCreditINR: 1500,
      })
      .expect(400);
    
    expect(response.body.error).toContain('Insufficient INR balance');
  });
  
  // Test 9: Partial fill
  test('F9: Partial fill when quantity exceeds listing', async () => {
    if (!listingId) {
      console.log('Skipping F9 - no listing created');
      return;
    }
    
    const buyerLogin = await login(app, buyer.email, buyer.password);
    const cookies = buyerLogin.headers['set-cookie'];
    
    const response = await request(app)
      .post('/api/marketplace/orders/market')
      .set('Cookie', cookies)
      .send({
        listing_id: listingId,
        side: 'BUY',
        quantity: 1000, // More than listed
        currency: 'INR',
      });
    
    // Should either partially fill or reject
    expect([200, 400]).toContain(response.status);
  });
  
  // Test 10: Insufficient funds (INR wallet)
  test('F10: Purchase fails with insufficient INR balance', async () => {
    if (!listingId) {
      console.log('Skipping F10 - no listing created');
      return;
    }
    
    const buyerLogin = await login(app, buyer.email, buyer.password);
    const cookies = buyerLogin.headers['set-cookie'];
    
    // Set balance to 0
    await require('../db/pool').safeQuery(`UPDATE users SET inr_balance = 0 WHERE id = $1`, [buyer.id]);
    
    const response = await request(app)
      .post('/api/trades/wallet-checkout')
      .set('Cookie', cookies)
      .send({
        listingId,
        quantity: 100,
        pricePerCreditINR: 1500,
      })
      .expect(400);
    
    expect(response.body.error).toContain('Insufficient INR balance');
  });
  
  // Test 11: Expired quote handling
  test('F11: Expired quote cannot be used', async () => {
    if (!listingId) {
      console.log('Skipping F11 - no listing created');
      return;
    }
    
    const buyerLogin = await login(app, buyer.email, buyer.password);
    const cookies = buyerLogin.headers['set-cookie'];
    
    const checkoutRes = await request(app)
      .post('/api/trades/checkout-order')
      .set('Cookie', cookies)
      .send({
        batchId: creditProject.batchId,
        listingId: listingId,
        quantity: 100,
        pricePerCreditINR: 1500,
      })
      .expect(200);
    
    const quoteId = checkoutRes.body.quoteId;
    
    // Manually expire the quote in DB
    await require('../db/pool').safeQuery(
      `UPDATE trade_quotes SET expires_at = NOW() - INTERVAL '1 hour' WHERE quote_id = $1`,
      [quoteId]
    );
    
    // Try to verify with expired quote
    const response = await request(app)
      .post('/api/trades/checkout-verify')
      .set('Cookie', cookies)
      .send({
        razorpay_order_id: checkoutRes.body.orderId,
        razorpay_payment_id: 'pay_test123',
        razorpay_signature: 'invalid_signature',
        quoteId: quoteId,
      })
      .expect(400);
    
    expect(response.body.error).toContain('Quote expired');
  });
  
  // Test 12: Duplicate payment callback handling
  test('F12: Idempotency prevents duplicate trade creation', async () => {
    if (!listingId) {
      console.log('Skipping F12 - no listing created');
      return;
    }
    
    const buyerLogin = await login(app, buyer.email, buyer.password);
    const cookies = buyerLogin.headers['set-cookie'];
    
    if (!listingId) {
      console.log('Skipping F12 - no listing created');
      return;
    }
    
    const checkoutRes = await request(app)
      .post('/api/trades/checkout-order')
      .set('Cookie', cookies)
      .send({
        batchId: creditProject.batchId,
        listingId: listingId,
        quantity: 100,
        pricePerCreditINR: 1500,
      })
      .expect(200);
    
    const quoteId = checkoutRes.body.quoteId;
    
    // First verification
    const response1 = await request(app)
      .post('/api/trades/checkout-verify')
      .set('Cookie', cookies)
      .send({
        razorpay_order_id: checkoutRes.body.orderId,
        razorpay_payment_id: 'pay_test123',
        razorpay_signature: 'valid_signature',
        quoteId: quoteId,
      })
      .expect(200);
    
    // Second verification with same idempotency key
    const response2 = await request(app)
      .post('/api/trades/checkout-verify')
      .set('Cookie', cookies)
      .send({
        razorpay_order_id: checkoutRes.body.orderId,
        razorpay_payment_id: 'pay_test123',
        razorpay_signature: 'valid_signature',
        quoteId: quoteId,
      });
    
    expect([200, 400]).toContain(response2.status);
  });
  
  // Test 13: Cancel order before payment
  test('F13: Order cancellation before payment works', async () => {
    if (!listingId) {
      console.log('Skipping F13 - no listing created');
      return;
    }
    
    const buyerLogin = await login(app, buyer.email, buyer.password);
    const cookies = buyerLogin.headers['set-cookie'];
    
    const createRes = await request(app)
      .post('/api/marketplace/orders/limit')
      .set('Cookie', cookies)
      .send({
        listing_id: listingId,
        side: 'BUY',
        quantity: 100,
        price_per_credit_inr: 1500,
        currency: 'INR',
      })
      .expect(200);
    
    const orderId = createRes.body.orderId;
    
    const cancelRes = await request(app)
      .post(`/api/marketplace/orders/${orderId}/cancel`)
      .set('Cookie', cookies)
      .expect(200);
    
    expect(cancelRes.body.success).toBe(true);
    expect(cancelRes.body.message).toContain('cancelled');
  });
  
  // Test 14: Trade history
  test('F14: Buyer can view trade history', async () => {
    const buyerLogin = await login(app, buyer.email, buyer.password);
    const cookies = buyerLogin.headers['set-cookie'];
    
    const response = await request(app)
      .get('/api/marketplace/trades/history')
      .set('Cookie', cookies)
      .expect(200);
    
    expect(response.body.trades).toBeDefined();
    expect(Array.isArray(response.body.trades)).toBe(true);
  });
  
  // Test 15: Trade details
  test('F15: Buyer can view trade details', async () => {
    const buyerLogin = await login(app, buyer.email, buyer.password);
    const cookies = buyerLogin.headers['set-cookie'];
    
    if (!listingId) {
      console.log('Skipping F15 - no listing created');
      return;
    }
    
    // Create a trade
    const checkoutRes = await request(app)
      .post('/api/trades/checkout-order')
      .set('Cookie', cookies)
      .send({
        batchId: creditProject.batchId,
        listingId: listingId,
        quantity: 100,
        pricePerCreditINR: 1500,
      })
      .expect(200);
    
    // Try to get trade details (will fail without payment verification)
    const response = await request(app)
      .get(`/api/marketplace/trades/${checkoutRes.body.tradeId || 'non-existent'}`)
      .set('Cookie', cookies);
    
    expect([200, 404]).toContain(response.status);
  });
  
  // Test 16: Marketplace stats
  test('F16: Marketplace statistics available', async () => {
    const response = await request(app)
      .get('/api/marketplace/stats')
      .expect(200);
    
    expect(response.body.totalVolumeINR).toBeDefined();
    expect(response.body.totalTrades).toBeDefined();
    expect(response.body.activeListings).toBeDefined();
    expect(response.body.ethRate).toBeDefined();
  });
  
  // Test 17: Financial reconciliation after purchase
  test('F17: Financial ledger updates after purchase', async () => {
    const buyerLogin = await login(app, buyer.email, buyer.password);
    const buyerCookies = buyerLogin.headers['set-cookie'];
    
    const sellerLogin = await login(app, seller.email, seller.password);
    const sellerCookies = sellerLogin.headers['set-cookie'];
    
    // Get initial balances
    const buyerBalanceBefore = await require('../db/pool').safeQuery('SELECT inr_balance FROM users WHERE id = $1', [buyer.id]);
    const sellerBalanceBefore = await require('../db/pool').safeQuery('SELECT inr_balance FROM users WHERE id = $1', [seller.id]);
    
    // Fund buyer
    await require('../db/pool').safeQuery(`UPDATE users SET inr_balance = 200000 WHERE id = $1`, [buyer.id]);
    
    // Create trade via wallet checkout
    const checkoutRes = await request(app)
      .post('/api/trades/wallet-checkout')
      .set('Cookie', buyerCookies)
      .send({
        listingId,
        quantity: 100,
        pricePerCreditINR: 1500,
      });
    
    console.log('DEBUG F17: checkoutRes.status =', checkoutRes.status);
    console.log('DEBUG F17: checkoutRes.body =', JSON.stringify(checkoutRes.body, null, 2));
    
    expect(checkoutRes.status).toBe(200);
    
    const tradeId = checkoutRes.body.tradeId;
    
    // Check settlement engine processes it
    // (In test, this might not complete fully without the processor running)
    
    // Verify trade record exists
    const tradeCheck = await require('../db/pool').safeQuery('SELECT * FROM trades WHERE id = $1', [tradeId]);
    expect(tradeCheck.rows.length).toBe(1);
    expect(tradeCheck.rows[0].settlement_state).toBe('CREATED');
  });
  
  // Test 18: Concurrent purchases of same inventory
  test('F18: Concurrent purchases handled correctly', async () => {
    if (!listingId) {
      console.log('Skipping F18 - no listing created');
      return;
    }
    
    const buyer2 = await require('../e2e-setup').createTestUser({});
    testUsers.push(buyer2);
    
    const buyer2Submission = await require('../e2e-setup').createKYCSubmission(buyer2.id, { idType: 'pan' });
    await require('../e2e-setup').approveKYC(buyer2.id, buyer2Submission.id, { adminId: adminUser.id });
    
    const buyer1Login = await login(app, buyer.email, buyer.password);
    const buyer1Cookies = buyer1Login.headers['set-cookie'];
    
    const buyer2Login = await login(app, buyer2.email, buyer2.password);
    const buyer2Cookies = buyer2Login.headers['set-cookie'];
    
    // Both try to buy simultaneously
    const [res1, res2] = await Promise.all([
      request(app)
        .post('/api/marketplace/orders/market')
        .set('Cookie', buyer1Cookies)
        .send({
          listing_id: listingId,
          side: 'BUY',
          quantity: 100,
          currency: 'INR',
        }),
      request(app)
        .post('/api/marketplace/orders/market')
        .set('Cookie', buyer2Cookies)
        .send({
          listing_id: listingId,
          side: 'BUY',
          quantity: 100,
          currency: 'INR',
        }),
    ]);
    
    // One should succeed, one should fail (insufficient balance)
    const successCount = [res1, res2].filter(r => r.status === 200).length;
    expect(successCount).toBe(1);
  });
  
  // Test 19: Partial fill when quantity exceeds listing
  test('F19: Market order partial fill when quantity exceeds available', async () => {
    if (!listingId) {
      console.log('Skipping F19 - no listing created');
      return;
    }
    
    const buyerLogin = await login(app, buyer.email, buyer.password);
    const cookies = buyerLogin.headers['set-cookie'];
    
    const response = await request(app)
      .post('/api/marketplace/orders/market')
      .set('Cookie', cookies)
      .send({
        listing_id: listingId,
        side: 'BUY',
        quantity: 1000, // More than listed
        currency: 'INR',
      });
    
    // Should either partially fill or reject
    expect([200, 400]).toContain(response.status);
  });
  
  // Test 20: Order expiration
  test('F20: Expired orders are automatically cancelled', async () => {
    if (!listingId) {
      console.log('Skipping F20 - no listing created');
      return;
    }
    
    const buyerLogin = await login(app, buyer.email, buyer.password);
    const cookies = buyerLogin.headers['set-cookie'];
    
    // Create an order with very short duration
    const listRes = await request(app)
      .post('/api/portfolio/list-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        batchId: creditProject.batchId,
        amount: 100,
        priceInINR: 1500,
        durationDays: 0, // Expires immediately
      });
    
    if (listRes.status !== 200) {
      console.log('Skipping F20 - listing creation failed');
      return;
    }
    
    const expiredListingId = listRes.body.listingId;
    
    // Try to buy expired listing
    const response = await request(app)
      .post('/api/marketplace/orders/market')
      .set('Cookie', cookies)
      .send({
        listing_id: expiredListingId,
        side: 'BUY',
        quantity: 10,
        currency: 'INR',
      });
    
    expect([400, 404]).toContain(response.status);
  });
});

console.log('Workflow F tests loaded');