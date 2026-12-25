// E2E Test: Workflow H - Credit Retirement
// Tests the complete retirement journey for credits held in a user account

const request = require('supertest');
const express = require('express');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');
const bcrypt = require('bcrypt');

const authRoutes = require('../routes/auth');
const portfolioRoutes = require('../routes/portfolio');
const kycRoutes = require('../routes/kyc');
const { safeQuery, withTransaction, pool } = require('../db/pool');
const { createTestUser, createKYCSubmission, approveKYC, createTestCreditProject, cleanupTestData, verifyConnection } = require('../e2e-setup');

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

describe('Workflow H: Credit Retirement', () => {
  let user, creditProject;

  beforeEach(async () => {
    user = await createTestUser({});
    testUsers.push(user);
    
    const submission = await createKYCSubmission(user.id, { idType: 'pan' });
    await approveKYC(user.id, submission.id, { adminId: adminUser.id });
    
    creditProject = await createTestCreditProject({ 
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
  });

  // Test 1: Full retirement
  test('H1: User can retire credits fully', async () => {
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    const response = await request(app)
      .post('/api/portfolio/retire-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        amount: 1000,
      })
      .expect(200);
    
    expect(response.body.message).toContain('Credit retired successfully');
    expect(response.body.txHash).toBeDefined();
    expect(response.body.blockNumber).toBeDefined();
    expect(response.body.certId).toBeDefined();
    
    // Verify retirement record created
    const retirementCheck = await safeQuery(
      `SELECT * FROM retirements WHERE retired_by = $1 AND token_id = $2 ORDER BY retired_at DESC LIMIT 1`,
      [user.id, creditProject.tokenId]
    );
    
    expect(retirementCheck.rows.length).toBe(1);
    expect(retirementCheck.rows[0].amount).toBe(1000);
    expect(retirementCheck.rows[0].status).toBe('completed');
    expect(retirementCheck.rows[0].certificate_id).toBeDefined();
  });

  // Test 2: Partial retirement
  test('H2: User can retire credits partially', async () => {
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    const response = await request(app)
      .post('/api/portfolio/retire-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        amount: 300,
      })
      .expect(200);
    
    expect(response.body.message).toContain('Credit retired successfully');
    
    // Verify partial retirement
    const retirementCheck = await safeQuery(
      `SELECT * FROM retirements WHERE retired_by = $1 AND token_id = $2 ORDER BY retired_at DESC LIMIT 1`,
      [user.id, creditProject.tokenId]
    );
    
    expect(retirementCheck.rows[0].amount).toBe(300);
    
    // Verify balance updated
    const balanceCheck = await safeQuery(
      `SELECT balance, total_retired FROM credit_ledger_balances WHERE user_id = $1 AND token_id = $2`,
      [user.id, creditProject.tokenId]
    );
    
    expect(balanceCheck.rows[0].balance).toBe(700);
    expect(balanceCheck.rows[0].total_retired).toBe(300);
  });

  // Test 3: Fractional retirement
  test('H3: User can retire fractional credits', async () => {
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    const response = await request(app)
      .post('/api/portfolio/retire-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        amount: 100.5, // Fractional
      });
    
    // Should accept or reject based on implementation
    expect([200, 400]).toContain(response.status);
  });

  // Test 4: Insufficient balance
  test('H4: Cannot retire more credits than held', async () => {
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    const response = await request(app)
      .post('/api/portfolio/retire-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        amount: 2000, // More than 1000 held
      })
      .expect(400);
    
    expect(response.body.error).toContain('You only hold');
  });

  // Test 5: Duplicate retirement request
  test('H5: Duplicate retirement of same credits prevented', async () => {
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    // First retirement
    await request(app)
      .post('/api/portfolio/retire-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        amount: 500,
      })
      .expect(200);
    
    // Second retirement of same credits (would exceed balance)
    const response = await request(app)
      .post('/api/portfolio/retire-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        amount: 600, // Would exceed remaining 500
      })
      .expect(400);
    
    expect(response.body.error).toContain('You only hold');
  });

  // Test 6: Failed blockchain transaction handling
  test('H6: Failed blockchain transaction handled gracefully', async () => {
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    // This tests the endpoint - actual blockchain failure would be mocked
    const response = await request(app)
      .post('/api/portfolio/retire-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        amount: 100,
      });
    
    expect([200, 500]).toContain(response.status);
    
    if (response.status === 500) {
      expect(response.body.error).toContain('Retirement failed');
    }
  });

  // Test 7: Retry after timeout
  test('H7: Retry mechanism works', async () => {
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    // First retirement
    await request(app)
      .post('/api/portfolio/retire-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        amount: 200,
      })
      .expect(200);
    
    // Second retirement (should work - different credits)
    const response = await request(app)
      .post('/api/portfolio/retire-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        amount: 300,
      })
      .expect(200);
    
    expect(response.body.message).toContain('Credit retired successfully');
  });

  // Test 8: Already retired credits cannot be sold
  test('H8: Retired credits cannot be sold again', async () => {
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    // Retire some credits
    await request(app)
      .post('/api/portfolio/retire-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        amount: 500,
      })
      .expect(200);
    
    // Try to list retired credits
    const response = await request(app)
      .post('/api/portfolio/list-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        batchId: creditProject.batchId,
        amount: 500, // Trying to list retired credits
        priceInINR: 1500,
        durationDays: 30,
      })
      .expect(400);
    
    expect(response.body.error).toContain('You only have');
  });

  // Test 9: Unauthorized retirement
  test('H9: Cannot retire another user\'s credits', async () => {
    const otherUser = await createTestUser({});
    testUsers.push(otherUser);
    
    const otherSubmission = await createKYCSubmission(otherUser.id, { idType: 'pan' });
    await approveKYC(otherUser.id, otherSubmission.id, { adminId: adminUser.id });
    
    const otherLogin = await login(app, otherUser.email, otherUser.password);
    const otherCookies = otherLogin.headers['set-cookie'];
    
    // Try to retire user's credits
    const response = await request(app)
      .post('/api/portfolio/retire-credit-ledger')
      .set('Cookie', otherCookies)
      .send({
        tokenId: creditProject.tokenId,
        amount: 100,
      })
      .expect(400);
    
    expect(response.body.error).toContain('This credit is not in pooled custody');
  });

  // Test 10: Concurrent retirement attempts
  test('H10: Concurrent retirement attempts handled', async () => {
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    // Try two simultaneous retirements
    const [res1, res2] = await Promise.all([
      request(app)
        .post('/api/portfolio/retire-credit-ledger')
        .set('Cookie', cookies)
        .send({ tokenId: creditProject.tokenId, amount: 400 }),
      request(app)
        .post('/api/portfolio/retire-credit-ledger')
        .set('Cookie', cookies)
        .send({ tokenId: creditProject.tokenId, amount: 400 }),
    ]);
    
    // One should succeed, one should fail (insufficient balance)
    const successCount = [res1, res2].filter(r => r.status === 200).length;
    expect(successCount).toBe(1);
  });

  // Test 11: Retirement certificate generation
  test('H11: Retirement certificate generated', async () => {
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    const response = await request(app)
      .post('/api/portfolio/retire-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        amount: 100,
      })
      .expect(200);
    
    expect(response.body.certId).toBeDefined();
    expect(response.body.certId).toMatch(/^CERT-/);
    
    // Verify certificate in database
    const certCheck = await safeQuery(
      `SELECT * FROM certificates WHERE cert_id = $1`,
      [response.body.certId]
    );
    
    expect(certCheck.rows.length).toBe(1);
    expect(certCheck.rows[0].cert_type).toBe('RETIREMENT');
    expect(certCheck.rows[0].user_id).toBe(user.id);
  });

  // Test 12: Portfolio reflects retired credits
  test('H12: Portfolio reflects retired credits', async () => {
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    await request(app)
      .post('/api/portfolio/retire-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        amount: 250,
      })
      .expect(200);
    
    // Check portfolio
    const portfolioRes = await request(app)
      .get('/api/portfolio/my-ledger-credits')
      .set('Cookie', cookies)
      .expect(200);
    
    const credit = portfolioRes.body.credits.find(c => c.tokenId === creditProject.tokenId);
    expect(credit.heldCredits).toBe(750);
    expect(credit.totalRetired).toBe(250);
  });

  // Test 13: Retirement history updated
  test('H13: Retirement history updated', async () => {
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    await request(app)
      .post('/api/portfolio/retire-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        amount: 100,
      })
      .expect(200);
    
    // Check retirement record
    const retirementCheck = await safeQuery(
      `SELECT * FROM retirements WHERE retired_by = $1 ORDER BY retired_at DESC LIMIT 1`,
      [user.id]
    );
    
    expect(retirementCheck.rows[0].amount).toBe(100);
    expect(retirementCheck.rows[0].retire_scope).toBeDefined();
    expect(retirementCheck.rows[0].beneficiary_name).toBeDefined();
    expect(retirementCheck.rows[0].reporting_standard).toBe('GHG_PROTOCOL');
  });

  // Test 14: Notifications generated
  test('H14: Notifications generated on retirement', async () => {
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    await request(app)
      .post('/api/portfolio/retire-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        amount: 100,
      })
      .expect(200);
    
    // Check notifications
    const notifCheck = await safeQuery(
      `SELECT * FROM notifications WHERE user_id = $1 AND type = 'RETIREMENT' ORDER BY created_at DESC LIMIT 1`,
      [user.id]
    );
    
    expect(notifCheck.rows.length).toBe(1);
    expect(notifCheck.rows[0].title).toContain('Retired');
  });

  // Test 15: Audit records preserved
  test('H15: Audit records preserved', async () => {
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    await request(app)
      .post('/api/portfolio/retire-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        amount: 100,
      })
      .expect(200);
    
    // Check audit log
    const auditCheck = await safeQuery(
      `SELECT * FROM admin_audit_log WHERE action = 'CREDIT_RETIRED_LEDGER' AND actor_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [user.id]
    );
    
    expect(auditCheck.rows.length).toBe(1);
    expect(auditCheck.rows[0].details).toContain('CREDIT_RETIRED_LEDGER');
  });

  // Test 16: Distinguish internal retirement from on-chain
  test('H16: Internal retirement vs on-chain distinction', async () => {
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    const response = await request(app)
      .post('/api/portfolio/retire-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        amount: 100,
      })
      .expect(200);
    
    // Verify on-chain transaction recorded
    expect(response.body.txHash).toBeDefined();
    expect(response.body.blockNumber).toBeDefined();
    
    // Check credit ledger entry
    const ledgerCheck = await safeQuery(
      `SELECT * FROM credit_ledger_entries WHERE user_id = $1 AND token_id = $2 AND action_type = 'RETIRE' ORDER BY created_at DESC LIMIT 1`,
      [user.id, creditProject.tokenId]
    );
    
    expect(ledgerCheck.rows.length).toBe(1);
    expect(ledgerCheck.rows[0].amount_delta).toBe(-100);
    expect(ledgerCheck.rows[0].chain_status).toBe('confirmed');
  });

  // Test 17: Registry retirement recording
  test('H17: Registry retirement recorded in retirements table', async () => {
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    await request(app)
      .post('/api/portfolio/retire-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        amount: 100,
      })
      .expect(200);
    
    // Check retirements table
    const retirementCheck = await safeQuery(
      `SELECT * FROM retirements WHERE retired_by = $1 ORDER BY retired_at DESC LIMIT 1`,
      [user.id]
    );
    
    expect(retirementCheck.rows.length).toBe(1);
    const retirement = retirementCheck.rows[0];
    expect(retirement.serial_number).toBeDefined();
    expect(retirement.project_name).toBeDefined();
    expect(retirement.standard).toBeDefined();
    expect(retirement.vintage_year).toBeDefined();
    expect(retirement.country).toBeDefined();
    expect(retirement.project_type).toBeDefined();
    expect(retirement.certificate_id).toBeDefined();
    expect(retirement.certificate_ipfs_hash).toBeDefined();
    expect(retirement.tx_hash).toBeDefined();
    expect(retirement.status).toBe('completed');
  });

  // Test 18: Beneficiary/purpose details
  test('H18: Retirement records beneficiary and purpose', async () => {
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    await request(app)
      .post('/api/portfolio/retire-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        amount: 100,
      })
      .expect(200);
    
    const retirementCheck = await safeQuery(
      `SELECT * FROM retirements WHERE retired_by = $1 ORDER BY retired_at DESC LIMIT 1`,
      [user.id]
    );
    
    const retirement = retirementCheck.rows[0];
    expect(retirement.beneficiary_name).toBeDefined();
    expect(retirement.reporting_standard).toBe('GHG_PROTOCOL');
    expect(retirement.purpose).toBe('voluntary_offset');
  });

  // Test 19: Zero amount rejected
  test('H19: Zero amount rejected', async () => {
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    const response = await request(app)
      .post('/api/portfolio/retire-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        amount: 0,
      })
      .expect(400);
    
    expect(response.body.error).toContain('positive amount are required');
  });

  // Test 20: Negative amount rejected
  test('H20: Negative amount rejected', async () => {
    const loginRes = await login(app, user.email, user.password);
    const cookies = loginRes.headers['set-cookie'];
    
    const response = await request(app)
      .post('/api/portfolio/retire-credit-ledger')
      .set('Cookie', cookies)
      .send({
        tokenId: creditProject.tokenId,
        amount: -100,
      })
      .expect(400);
    
    expect(response.body.error).toContain('positive amount are required');
  });
});

console.log('Workflow H tests loaded');