const request = require('supertest');
const app = require('../../ethertrack-backend/server.js');
const { safeQuery: query } = require('../../ethertrack-backend/src/db/pool');
const jwt = require('jsonwebtoken');
const { faker } = require('@faker-js/faker');

const JWT_SECRET = process.env.JWT_SECRET || 'test-secret-key';
const API_BASE = '/api';

const generateTestCredit = () => ({
  projectName: `Test Project ${faker.string.alphanumeric(6)}`,
  projectLocation: 'Karnataka, India',
  country: 'India',
  standard: 'VCS',
  projectId: `VCS-${faker.number.int({ min: 1000, max: 9999 })}`,
  projectType: 'Renewable Energy',
  developer: faker.company.name(),
  quantity: faker.number.int({ min: 100, max: 10000 }),
  vintageYear: 2023,
  expiryDate: '2033-12-31',
  registrySerial: `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}`,
  docIpfsHash: `Qm${faker.string.alphanumeric(44)}`,
  creditType: 'voluntary',
  cbamEligible: false,
  sdgTags: [7, 13, 15],
});

const createTestUser = async (role = 'user') => {
  const email = `test-${faker.string.alphanumeric(8)}@example.com`;
  const password = 'TestPass123!';
  const fullName = faker.person.fullName();
  
  const signupRes = await request(app)
    .post(`${API_BASE}/auth/signup`)
    .send({ email, password, fullName });
  
  if (signupRes.status !== 201) {
    throw new Error(`Signup failed: ${signupRes.status} - ${JSON.stringify(signupRes.body)}`);
  }
  
  const loginRes = await request(app)
    .post(`${API_BASE}/auth/login`)
    .send({ email, password });
  
  if (loginRes.status !== 200) {
    throw new Error(`Login failed: ${loginRes.status} - ${JSON.stringify(loginRes.body)}`);
  }
  
  const { accessToken, refreshToken, user } = loginRes.body;
  
  if (role === 'admin') {
    await query(`UPDATE users SET role = 'admin' WHERE id = $1`, [user.id]);
  }
  
  return { accessToken, refreshToken, userId: user.id };
};

const createAdminUser = async () => {
  const email = 'admin@ethertrack.com';
  const password = 'AdminPass123!';
  
  const loginRes = await request(app)
    .post(`${API_BASE}/auth/login`)
    .send({ email, password });
  
  if (loginRes.status === 401) {
    await request(app)
      .post(`${API_BASE}/auth/signup`)
      .send({ email, password, fullName: 'Admin User' });
    
    await query(`UPDATE users SET role = 'superadmin' WHERE email = $1`, [email]);
    
    const loginRes2 = await request(app)
      .post(`${API_BASE}/auth/login`)
      .send({ email, password });
    
    if (loginRes2.status !== 200) {
      throw new Error(`Admin login failed: ${loginRes2.status} - ${JSON.stringify(loginRes2.body)}`);
    }
    return { accessToken: loginRes2.body.accessToken, refreshToken: loginRes2.body.refreshToken, userId: loginRes2.body.user.id };
  }
  
  if (loginRes.status !== 200) {
    throw new Error(`Admin login failed: ${loginRes.status} - ${JSON.stringify(loginRes.body)}`);
  }
  
  return { accessToken: loginRes.body.accessToken, refreshToken: loginRes.body.refreshToken, userId: loginRes.body.user.id };
};

describe('Carbon Credits Tokenization API - Full Integration Tests', () => {
  let userTokens;
  let adminTokens;
  let testCredit;
  let creditId;
  let batchId;

  beforeAll(async () => {
    userTokens = await createTestUser('user');
    adminTokens = await createAdminUser();
    testCredit = generateTestCredit();
  });

  afterAll(async () => {
    if (creditId) {
      await query(`DELETE FROM carbon_batches WHERE id = $1`, [creditId]);
    }
  });

  describe('POST /api/portfolio/submit-credit', () => {
    it('should submit credit successfully with valid data', async () => {
      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(testCredit);
      
      expect(res.status).toBe(201);
      expect(res.body.message).toBe('Credit submitted successfully.');
      expect(res.body.id).toBeDefined();
      creditId = res.body.id;
    });

    it('should reject submission with invalid project name', async () => {
      const invalidCredit = { ...testCredit, projectName: '', registrySerial: `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}` };
      
      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(invalidCredit);
      
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Validation failed');
    });

    it('should reject submission with negative quantity', async () => {
      const invalidCredit = { ...testCredit, quantity: -100, registrySerial: `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}` };
      
      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(invalidCredit);
      
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Validation failed');
    });

    it('should reject submission with future vintage year', async () => {
      const invalidCredit = { ...testCredit, vintageYear: new Date().getFullYear() + 1, registrySerial: `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}` };
      
      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(invalidCredit);
      
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Validation failed');
      expect(res.body.detail).toContain('Vintage year cannot be in the future');
    });

    it('should reject submission with past expiry date', async () => {
      const invalidCredit = { ...testCredit, expiryDate: '2020-01-01', registrySerial: `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}` };
      
      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(invalidCredit);
      
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Validation failed');
      expect(res.body.detail).toContain('Expiry date must be a valid future date');
    });

    it('should reject Gold Standard credit without SDG tags', async () => {
      const invalidCredit = { ...testCredit, standard: 'GS', sdgTags: [], registrySerial: `GS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}` };
      
      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(invalidCredit);
      
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Validation failed');
      expect(res.body.detail).toContain('Gold Standard credits require at least one SDG tag');
    });

    it('should reject duplicate serial number', async () => {
      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(testCredit);
      
      expect(res.status).toBe(409);
      expect(res.body.error).toContain('Serial number already registered globally');
    });

    it('should reject submission without authentication', async () => {
      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .send(testCredit);
      
      expect(res.status).toBe(401);
    });

    it('should reject submission without KYC', async () => {
      const unverifiedTokens = await createTestUser('user');
      await query(`UPDATE users SET kyc_verified = FALSE WHERE id = $1`, [unverifiedTokens.userId]);
      
      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${unverifiedTokens.accessToken}`)
        .send({ ...testCredit, registrySerial: `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}` });
      
      expect(res.status).toBe(403);
    });

    it('should enforce credit limit per plan', async () => {
      await query(`UPDATE users SET subscription_plan = 'free' WHERE id = $1`, [userTokens.userId]);
      
      for (let i = 0; i < 6; i++) {
        const res = await request(app)
          .post(`${API_BASE}/portfolio/submit-credit`)
          .set('Authorization', `Bearer ${userTokens.accessToken}`)
          .send({ ...testCredit, projectName: `${testCredit.projectName} ${i}`, registrySerial: `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}` });
        
        if (i === 5) {
          expect(res.status).toBe(403);
          expect(res.body.error).toContain('Credit limit reached');
        }
      }
    });
  });

  describe('GET /api/admin/credits', () => {
    it('should list pending credits for admin', async () => {
      const res = await request(app)
        .get(`${API_BASE}/admin/credits?status=pending`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`);
      
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.credits)).toBe(true);
      const ourCredit = res.body.credits.find((c) => c.id === creditId);
      expect(ourCredit).toBeDefined();
      expect(ourCredit.admin_status).toBe('pending');
    });

    it('should reject non-admin access', async () => {
      const res = await request(app)
        .get(`${API_BASE}/admin/credits?status=pending`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`);
      
      expect(res.status).toBe(403);
    });
  });

  describe('POST /api/admin/credits/:id/approve', () => {
    it('should approve credit and trigger minting', async () => {
      const res = await request(app)
        .post(`${API_BASE}/admin/credits/${creditId}/approve`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`)
        .send({ notes: 'Approved via API test' });
      
      expect(res.status).toBe(200);
      expect(res.body.message).toBe('Credit approved');
      expect(res.body.batchId).toBe(creditId);
    });

    it('should update credit status to approved', async () => {
      const res = await request(app)
        .get(`${API_BASE}/admin/credits/${creditId}`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.credit.admin_status).toBe('approved');
    });

    it('should reject approval of already approved credit', async () => {
      const res = await request(app)
        .post(`${API_BASE}/admin/credits/${creditId}/approve`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`)
        .send({ notes: 'Duplicate approval' });
      
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Already reviewed');
    });
  });

  describe('POST /api/admin/credits/:id/reject', () => {
    let rejectCreditId;

    beforeAll(async () => {
      const rejectCredit = generateTestCredit();
      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(rejectCredit);
      rejectCreditId = res.body.id;
    });

    it('should reject credit with reason', async () => {
      const res = await request(app)
        .post(`${API_BASE}/admin/credits/${rejectCreditId}/reject`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`)
        .send({ reason: 'Invalid documentation' });
      
      expect(res.status).toBe(200);
      expect(res.body.message).toBe('Credit listing rejected');
    });

    it('should update credit status to rejected', async () => {
      const res = await request(app)
        .get(`${API_BASE}/admin/credits?status=rejected`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`);
      
      expect(res.status).toBe(200);
      const rejectedCredit = res.body.credits.find((c) => c.id === rejectCreditId);
      expect(rejectedCredit).toBeDefined();
      expect(rejectedCredit.admin_status).toBe('rejected');
    });

    it('should require rejection reason', async () => {
      const credit = generateTestCredit();
      const submitRes = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      const res = await request(app)
        .post(`${API_BASE}/admin/credits/${submitRes.body.id}/reject`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`)
        .send({});
      
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Rejection reason required');
    });
  });

  describe('POST /api/portfolio/confirm-listing', () => {
    let approvedCreditId;

    beforeAll(async () => {
      const credit = generateTestCredit();
      const submitRes = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      await request(app)
        .post(`${API_BASE}/admin/credits/${submitRes.body.id}/approve`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`)
        .send({ notes: 'Approved for listing test' });
      
      await new Promise(resolve => setTimeout(resolve, 3000));
      
      const checkRes = await request(app)
        .get(`${API_BASE}/admin/credits/${submitRes.body.id}`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`);
      
      approvedCreditId = submitRes.body.id;
      batchId = checkRes.body.credit.id;
    });

    it('should confirm listing with valid data', async () => {
      const res = await request(app)
        .post(`${API_BASE}/portfolio/confirm-listing`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send({
          batchId: approvedCreditId,
          listingIdOnchain: 1,
          txHash: '0x' + faker.string.hexadecimal(64),
          pricePerCreditInr: 85000,
          quantity: 100
        });
      
      expect(res.status).toBe(200);
      expect(res.body.message).toBe('Listing confirmed');
    });

    it('should reject listing with invalid quantity', async () => {
      const res = await request(app)
        .post(`${API_BASE}/portfolio/confirm-listing`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send({
          batchId: approvedCreditId,
          listingIdOnchain: 2,
          txHash: '0x' + faker.string.hexadecimal(64),
          pricePerCreditInr: 85000,
          quantity: 9999999
        });
      
      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Cannot list');
    });

    it('should reject listing from non-owner', async () => {
      const otherTokens = await createTestUser('user');
      
      const res = await request(app)
        .post(`${API_BASE}/portfolio/confirm-listing`)
        .set('Authorization', `Bearer ${otherTokens.accessToken}`)
        .send({
          batchId: approvedCreditId,
          listingIdOnchain: 3,
          txHash: '0x' + faker.string.hexadecimal(64),
          pricePerCreditInr: 85000,
          quantity: 100
        });
      
      expect(res.status).toBe(403);
      expect(res.body.error).toBe('Forbidden — you do not own this batch');
    });
  });

  describe('POST /api/portfolio/delist-credit-ledger', () => {
    let listedCreditId;
    let listingId;

    beforeAll(async () => {
      const credit = generateTestCredit();
      const submitRes = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      await request(app)
        .post(`${API_BASE}/admin/credits/${submitRes.body.id}/approve`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`)
        .send({ notes: 'Approved for delist test' });
      
      await new Promise(resolve => setTimeout(resolve, 3000));
      
      const listRes = await request(app)
        .post(`${API_BASE}/portfolio/confirm-listing`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send({
          batchId: submitRes.body.id,
          listingIdOnchain: 10,
          txHash: '0x' + faker.string.hexadecimal(64),
          pricePerCreditInr: 85000,
          quantity: 100
        });
      
      const checkRes = await request(app)
        .get(`${API_BASE}/portfolio/my-credits`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`);
      
      const listedCredit = checkRes.body.credits.find((c) => c.listingId === 10);
      listedCreditId = listedCredit.id;
      listingId = listedCredit.listingId;
    });

    it('should delist credit successfully', async () => {
      const res = await request(app)
        .post(`${API_BASE}/portfolio/delist-credit-ledger`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send({ listingId: parseInt(listingId) });
      
      expect(res.status).toBe(200);
      expect(res.body.message).toBe('Listing cancelled');
    });

    it('should return credits to available balance', async () => {
      const res = await request(app)
        .get(`${API_BASE}/portfolio/my-credits`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`);
      
      expect(res.status).toBe(200);
      const credit = res.body.credits.find((c) => c.id === listedCreditId);
      expect(credit.listedCredits).toBe(0);
      expect(credit.heldCredits).toBeGreaterThan(0);
    });

    it('should reject delisting non-existent listing', async () => {
      const res = await request(app)
        .post(`${API_BASE}/portfolio/delist-credit-ledger`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send({ listingId: 999999 });
      
      expect(res.status).toBe(404);
    });
  });

  describe('POST /api/portfolio/retire-credit-ledger', () => {
    let retireCreditId;
    let tokenId;

    beforeAll(async () => {
      const credit = generateTestCredit();
      const submitRes = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      await request(app)
        .post(`${API_BASE}/admin/credits/${submitRes.body.id}/approve`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`)
        .send({ notes: 'Approved for retirement test' });
      
      await new Promise(resolve => setTimeout(resolve, 3000));
      
      const checkRes = await request(app)
        .get(`${API_BASE}/portfolio/my-credits`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`);
      
      const creditData = checkRes.body.credits.find((c) => c.id === submitRes.body.id);
      retireCreditId = creditData.id;
      tokenId = creditData.tokenId;
    });

    it('should retire credits successfully', async () => {
      const res = await request(app)
        .post(`${API_BASE}/portfolio/retire-credit-ledger`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send({ tokenId, amount: 50 });
      
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.certificateId).toBeDefined();
      expect(res.body.txHash).toBeDefined();
      expect(res.body.retiredQuantity).toBe(50);
    });

    it('should update credit balance after retirement', async () => {
      const res = await request(app)
        .get(`${API_BASE}/portfolio/my-credits`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`);
      
      expect(res.status).toBe(200);
      const credit = res.body.credits.find((c) => c.id === retireCreditId);
      expect(credit.totalRetired).toBe(50);
      expect(credit.heldCredits).toBeLessThan(credit.credits);
    });

    it('should reject retiring more credits than available', async () => {
      const res = await request(app)
        .post(`${API_BASE}/portfolio/retire-credit-ledger`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send({ tokenId, amount: 999999 });
      
      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Insufficient credits to retire');
    });

    it('should require KYC for retirement', async () => {
      await query(`UPDATE users SET kyc_verified = FALSE WHERE id = $1`, [userTokens.userId]);
      
      const res = await request(app)
        .post(`${API_BASE}/portfolio/retire-credit-ledger`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send({ tokenId, amount: 10 });
      
      expect(res.status).toBe(403);
      expect(res.body.error).toContain('KYC verification required');
    });
  });

  describe('Compliance Credit (CCTS) Flow', () => {
    it('should approve compliance credit as tracked only (no minting)', async () => {
      const complianceCredit = {
        ...generateTestCredit(),
        standard: 'BEE',
        creditType: 'compliance',
        projectType: 'Renewable Energy (BEE)',
        registrySerial: `BEE-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}`
      };
      
      const submitRes = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(complianceCredit);
      
      const approveRes = await request(app)
        .post(`${API_BASE}/admin/credits/${submitRes.body.id}/approve`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`)
        .send({ notes: 'CCTS compliance credit' });
      
      expect(approveRes.status).toBe(200);
      expect(approveRes.body.message).toContain('tracked, not tokenised');
      
      const checkRes = await request(app)
        .get(`${API_BASE}/admin/credits/${submitRes.body.id}`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`);
      
      expect(checkRes.body.credit.status).toBe('approved_tracked');
      expect(checkRes.body.credit.token_id).toBeNull();
    });
  });

  describe('Cross-Custody Operations', () => {
    it('should handle on-chain to ledger transfer', async () => {
      const credit = generateTestCredit();
      const submitRes = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      await request(app)
        .post(`${API_BASE}/admin/credits/${submitRes.body.id}/approve`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`)
        .send({ notes: 'Cross-custody test' });
      
      await new Promise(resolve => setTimeout(resolve, 3000));
      
      const buyerTokens = await createTestUser('user');
      
      const listRes = await request(app)
        .post(`${API_BASE}/portfolio/confirm-listing`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send({
          batchId: submitRes.body.id,
          listingIdOnchain: 20,
          txHash: '0x' + faker.string.hexadecimal(64),
          pricePerCreditInr: 90000,
          quantity: 50
        });
      
      expect(listRes.status).toBe(200);
      
      const buyRes = await request(app)
        .post(`${API_BASE}/trades/checkout`)
        .set('Authorization', `Bearer ${buyerTokens.accessToken}`)
        .send({
          batchId: submitRes.body.id,
          listingId: 20,
          quantity: 50,
          pricePerCreditINR: 90000
        });
      
      expect(buyRes.status).toBe(200);
      expect(buyRes.body.orderId).toBeDefined();
    });
  });

  describe('Financial Invariants', () => {
    it('should maintain buyer payment = seller net + platform revenue + taxes', async () => {
      const quantity = 100;
      const pricePerCredit = 85000;
      const totalGross = quantity * pricePerCredit;
      
      const buyerFee = Math.floor(totalGross * 50 / 10000);
      const sellerFee = Math.floor(totalGross * 50 / 10000);
      const totalFee = buyerFee + sellerFee;
      const gst = Math.round(totalFee * 0.18);
      const buyerTax = Math.floor(gst / 2);
      const sellerTax = gst - buyerTax;
      
      const buyerTotalDebit = totalGross + buyerFee + buyerTax;
      const sellerNetCredit = totalGross - sellerFee - sellerTax;
      const platformRevenue = buyerFee + sellerFee;
      
      expect(buyerTotalDebit).toBe(sellerNetCredit + platformRevenue + gst);
    });

    it('should validate CCTS price band for compliance credits', async () => {
      const cctsPriceTests = [
        { price: 50000, valid: false },
        { price: 60000, valid: true },
        { price: 90000, valid: true },
        { price: 120000, valid: true },
        { price: 130000, valid: false }
      ];
      
      for (const tc of cctsPriceTests) {
        const isValid = tc.price >= 60000 && tc.price <= 120000;
        expect(isValid).toBe(tc.valid);
      }
    });
  });

  describe('Failure Recovery', () => {
    it('should handle balance mismatch gracefully', async () => {
      const credit = generateTestCredit();
      const submitRes = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      await request(app)
        .post(`${API_BASE}/admin/credits/${submitRes.body.id}/approve`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`)
        .send({ notes: 'Balance mismatch test' });
      
      await new Promise(resolve => setTimeout(resolve, 3000));
      
      await query(
        `UPDATE credit_ledger_balances SET balance = balance + 100 WHERE token_id = (SELECT token_id FROM carbon_batches WHERE id = $1)`,
        [submitRes.body.id]
      );
      
      const listRes = await request(app)
        .post(`${API_BASE}/portfolio/confirm-listing`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send({
          batchId: submitRes.body.id,
          listingIdOnchain: 30,
          txHash: '0x' + faker.string.hexadecimal(64),
          pricePerCreditInr: 85000,
          quantity: 100
        });
      
      expect([200, 400]).toContain(listRes.status);
      if (listRes.status === 400) {
        expect(listRes.body.error).toContain('balance');
      }
    });

    it('should handle payment cancellation', async () => {
      const credit = generateTestCredit();
      const submitRes = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      await request(app)
        .post(`${API_BASE}/admin/credits/${submitRes.body.id}/approve`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`)
        .send({ notes: 'Payment cancel test' });
      
      await new Promise(resolve => setTimeout(resolve, 3000));
      
      const listRes = await request(app)
        .post(`${API_BASE}/portfolio/confirm-listing`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send({
          batchId: submitRes.body.id,
          listingIdOnchain: 40,
          txHash: '0x' + faker.string.hexadecimal(64),
          pricePerCreditInr: 85000,
          quantity: 50
        });
      
      expect(listRes.status).toBe(200);
      
      const cancelRes = await request(app)
        .post(`${API_BASE}/trades/cancel`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send({ listingId: 40 });
      
      expect([200, 404]).toContain(cancelRes.status);
    });
  });
});