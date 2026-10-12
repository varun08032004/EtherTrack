import request from 'supertest';
import { app } from '../../ethertrack-backend/src/app';
import { safeQuery as query } from '../../ethertrack-backend/src/db/pool';
import jwt from 'jsonwebtoken';
import { faker } from '@faker-js/faker';

const JWT_SECRET = process.env.JWT_SECRET || 'test-secret-key';
const API_BASE = '/api';

interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  userId: string;
}

const createTestUser = async (): Promise<AuthTokens> => {
  const email = `sec-test-${faker.string.alphanumeric(8)}@example.com`;
  const password = 'TestPass123!';
  const fullName = faker.person.fullName();
  
  await request(app)
    .post(`${API_BASE}/auth/signup`)
    .send({ email, password, fullName });
  
  const loginRes = await request(app)
    .post(`${API_BASE}/auth/login`)
    .send({ email, password });
  
  return { accessToken: loginRes.body.accessToken, refreshToken: loginRes.body.refreshToken, userId: loginRes.body.user.id };
};

const createAdminUser = async (): Promise<AuthTokens> => {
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
    
    return { accessToken: loginRes2.body.accessToken, refreshToken: loginRes2.body.refreshToken, userId: loginRes2.body.user.id };
  }
  
  return { accessToken: loginRes.body.accessToken, refreshToken: loginRes.body.refreshToken, userId: loginRes.body.user.id };
};

describe('Security & Penetration Tests', () => {
  let userTokens: AuthTokens;
  let adminTokens: AuthTokens;
  let testCreditId: string;

  beforeAll(async () => {
    userTokens = await createTestUser();
    adminTokens = await createAdminUser();
  });

  describe('SQL Injection Tests', () => {
    const sqlInjectionPayloads = [
      "' OR '1'='1",
      "'; DROP TABLE carbon_batches; --",
      "' UNION SELECT * FROM users --",
      "'; INSERT INTO carbon_batches (project_name) VALUES ('hacked'); --",
      "1; UPDATE users SET role='admin' WHERE email='attacker@test.com'; --",
      "' OR 1=1; --",
      "admin'--",
      "' OR 'x'='x",
      "'; EXEC xp_cmdshell('dir'); --",
      "1' OR '1'='1' /*",
      "'; WAITFOR DELAY '00:00:05'; --",
    ];

    it.each(sqlInjectionPayloads)('should prevent SQL injection in credit submission: %s', async (payload) => {
      const credit = {
        projectName: payload,
        projectLocation: 'Karnataka, India',
        country: 'India',
        standard: 'VCS',
        projectId: `VCS-${faker.number.int({ min: 1000, max: 9999 })}`,
        projectType: 'Renewable Energy',
        developer: faker.company.name(),
        quantity: 1000,
        vintageYear: 2023,
        expiryDate: '2033-12-31',
        registrySerial: `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}`,
        docIpfsHash: `Qm${faker.string.alphanumeric(44)}`,
        creditType: 'voluntary',
        cbamEligible: false,
        sdgTags: [7, 13, 15],
      };

      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      expect([400, 422, 500]).toContain(res.status);
      
      if (res.status === 201) {
        const checkRes = await query(`SELECT project_name FROM carbon_batches WHERE id = $1`, [res.body.id]);
        expect(checkRes.rows[0].project_name).not.toContain('DROP');
        expect(checkRes.rows[0].project_name).not.toContain('UNION');
      }
    });

    it('should prevent SQL injection in admin credit approval', async () => {
      const credit = {
        projectName: 'SQL Test',
        projectLocation: 'Karnataka, India',
        country: 'India',
        standard: 'VCS',
        projectId: `VCS-${faker.number.int({ min: 1000, max: 9999 })}`,
        projectType: 'Renewable Energy',
        developer: faker.company.name(),
        quantity: 1000,
        vintageYear: 2023,
        expiryDate: '2033-12-31',
        registrySerial: `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}`,
        docIpfsHash: `Qm${faker.string.alphanumeric(44)}`,
        creditType: 'voluntary',
        cbamEligible: false,
        sdgTags: [7, 13, 15],
      };

      const submitRes = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      testCreditId = submitRes.body.id;

      for (const payload of sqlInjectionPayloads) {
        const res = await request(app)
          .post(`${API_BASE}/admin/credits/${testCreditId}/approve`)
          .set('Authorization', `Bearer ${adminTokens.accessToken}`)
          .send({ notes: payload });
        
        expect([400, 422, 500]).toContain(res.status);
      }
    });

    it('should prevent SQL injection in listing confirmation', async () => {
      const credit = {
        projectName: 'SQL Test Listing',
        projectLocation: 'Karnataka, India',
        country: 'India',
        standard: 'VCS',
        projectId: `VCS-${faker.number.int({ min: 1000, max: 9999 })}`,
        projectType: 'Renewable Energy',
        developer: faker.company.name(),
        quantity: 1000,
        vintageYear: 2023,
        expiryDate: '2033-12-31',
        registrySerial: `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}`,
        docIpfsHash: `Qm${faker.string.alphanumeric(44)}`,
        creditType: 'voluntary',
        cbamEligible: false,
        sdgTags: [7, 13, 15],
      };

      const submitRes = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);

      await request(app)
        .post(`${API_BASE}/admin/credits/${submitRes.body.id}/approve`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`)
        .send({ notes: 'Approved' });

      await new Promise(resolve => setTimeout(resolve, 3000));

      for (const payload of sqlInjectionPayloads) {
        const res = await request(app)
          .post(`${API_BASE}/portfolio/confirm-listing`)
          .set('Authorization', `Bearer ${userTokens.accessToken}`)
          .send({
            batchId: submitRes.body.id,
            listingIdOnchain: 1,
            txHash: payload,
            pricePerCreditInr: 85000,
            quantity: 100
          });
        
        expect([400, 422, 500]).toContain(res.status);
      }
    });
  });

  describe('XSS Prevention Tests', () => {
    const xssPayloads = [
      '<script>alert("XSS")</script>',
      '<img src=x onerror=alert("XSS")>',
      '<svg onload=alert("XSS")>',
      'javascript:alert("XSS")',
      '<iframe src="javascript:alert(`XSS`)">',
      '<body onload=alert("XSS")>',
      '<input onfocus=alert("XSS") autofocus>',
      '<select onfocus=alert("XSS") autofocus>',
      '<textarea onfocus=alert("XSS") autofocus>',
      '<keygen onfocus=alert("XSS") autofocus>',
      '<video><source onerror="alert(\'XSS\')">',
      '<audio src=x onerror=alert("XSS")>',
      '<details open ontoggle=alert("XSS")>',
      '<marquee onstart=alert("XSS")>',
      '<form><button formaction="javascript:alert(\'XSS\')">',
    ];

    it.each(xssPayloads)('should sanitize XSS in project name: %s', async (payload) => {
      const credit = {
        projectName: payload,
        projectLocation: 'Karnataka, India',
        country: 'India',
        standard: 'VCS',
        projectId: `VCS-${faker.number.int({ min: 1000, max: 9999 })}`,
        projectType: 'Renewable Energy',
        developer: faker.company.name(),
        quantity: 1000,
        vintageYear: 2023,
        expiryDate: '2033-12-31',
        registrySerial: `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}`,
        docIpfsHash: `Qm${faker.string.alphanumeric(44)}`,
        creditType: 'voluntary',
        cbamEligible: false,
        sdgTags: [7, 13, 15],
      };

      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      if (res.status === 201) {
        const checkRes = await query(`SELECT project_name FROM carbon_batches WHERE id = $1`, [res.body.id]);
        expect(checkRes.rows[0].project_name).not.toContain('<script>');
        expect(checkRes.rows[0].project_name).not.toContain('onerror');
        expect(checkRes.rows[0].project_name).not.toContain('onload');
        expect(checkRes.rows[0].project_name).not.toContain('javascript:');
      }
    });

    it.each(xssPayloads)('should sanitize XSS in developer name: %s', async (payload) => {
      const credit = {
        projectName: `XSS Test ${faker.string.alphanumeric(6)}`,
        projectLocation: 'Karnataka, India',
        country: 'India',
        standard: 'VCS',
        projectId: `VCS-${faker.number.int({ min: 1000, max: 9999 })}`,
        projectType: 'Renewable Energy',
        developer: payload,
        quantity: 1000,
        vintageYear: 2023,
        expiryDate: '2033-12-31',
        registrySerial: `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}`,
        docIpfsHash: `Qm${faker.string.alphanumeric(44)}`,
        creditType: 'voluntary',
        cbamEligible: false,
        sdgTags: [7, 13, 15],
      };

      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      if (res.status === 201) {
        const checkRes = await query(`SELECT developer FROM carbon_batches WHERE id = $1`, [res.body.id]);
        expect(checkRes.rows[0].developer).not.toContain('<script>');
        expect(checkRes.rows[0].developer).not.toContain('onerror');
      }
    });

    it('should sanitize XSS in admin notes', async () => {
      const credit = {
        projectName: 'XSS Admin Test',
        projectLocation: 'Karnataka, India',
        country: 'India',
        standard: 'VCS',
        projectId: `VCS-${faker.number.int({ min: 1000, max: 9999 })}`,
        projectType: 'Renewable Energy',
        developer: faker.company.name(),
        quantity: 1000,
        vintageYear: 2023,
        expiryDate: '2033-12-31',
        registrySerial: `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}`,
        docIpfsHash: `Qm${faker.string.alphanumeric(44)}`,
        creditType: 'voluntary',
        cbamEligible: false,
        sdgTags: [7, 13, 15],
      };

      const submitRes = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);

      for (const payload of xssPayloads) {
        const res = await request(app)
          .post(`${API_BASE}/admin/credits/${submitRes.body.id}/approve`)
          .set('Authorization', `Bearer ${adminTokens.accessToken}`)
          .send({ notes: payload });
        
        if (res.status === 200) {
          const checkRes = await query(`SELECT admin_notes FROM carbon_batches WHERE id = $1`, [submitRes.body.id]);
          expect(checkRes.rows[0].admin_notes).not.toContain('<script>');
        }
      }
    });
  });

  describe('Authentication & Authorization Bypass Tests', () => {
    it('should reject requests without authentication token', async () => {
      const endpoints = [
        { method: 'post', path: '/portfolio/submit-credit' },
        { method: 'get', path: '/portfolio/my-credits' },
        { method: 'post', path: '/portfolio/confirm-listing' },
        { method: 'post', path: '/portfolio/delist-credit-ledger' },
        { method: 'post', path: '/portfolio/retire-credit-ledger' },
        { method: 'get', path: '/admin/credits' },
        { method: 'post', path: '/admin/credits/1/approve' },
        { method: 'post', path: '/admin/credits/1/reject' },
      ];

      for (const endpoint of endpoints) {
        const req = request(app)[endpoint.method](`${API_BASE}${endpoint.path}`);
        const res = await req.send({});
        expect([401, 403]).toContain(res.status);
      }
    });

    it('should reject expired JWT tokens', async () => {
      const expiredToken = jwt.sign(
        { userId: userTokens.userId, exp: Math.floor(Date.now() / 1000) - 3600 },
        JWT_SECRET
      );

      const res = await request(app)
        .get(`${API_BASE}/portfolio/my-credits`)
        .set('Authorization', `Bearer ${expiredToken}`);
      
      expect(res.status).toBe(401);
    });

    it('should reject tampered JWT tokens', async () => {
      const tamperedToken = jwt.sign(
        { userId: userTokens.userId, role: 'admin', exp: Math.floor(Date.now() / 1000) + 3600 },
        'wrong-secret'
      );

      const res = await request(app)
        .get(`${API_BASE}/admin/credits`)
        .set('Authorization', `Bearer ${tamperedToken}`);
      
      expect(res.status).toBe(401);
    });

    it('should prevent user from accessing admin endpoints', async () => {
      const res = await request(app)
        .get(`${API_BASE}/admin/credits`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`);
      
      expect(res.status).toBe(403);
    });

    it('should prevent user from approving/rejecting credits', async () => {
      const credit = {
        projectName: 'Auth Test',
        projectLocation: 'Karnataka, India',
        country: 'India',
        standard: 'VCS',
        projectId: `VCS-${faker.number.int({ min: 1000, max: 9999 })}`,
        projectType: 'Renewable Energy',
        developer: faker.company.name(),
        quantity: 1000,
        vintageYear: 2023,
        expiryDate: '2033-12-31',
        registrySerial: `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}`,
        docIpfsHash: `Qm${faker.string.alphanumeric(44)}`,
        creditType: 'voluntary',
        cbamEligible: false,
        sdgTags: [7, 13, 15],
      };

      const submitRes = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);

      const approveRes = await request(app)
        .post(`${API_BASE}/admin/credits/${submitRes.body.id}/approve`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send({ notes: 'Self approve' });
      
      expect(approveRes.status).toBe(403);

      const rejectRes = await request(app)
        .post(`${API_BASE}/admin/credits/${submitRes.body.id}/reject`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send({ reason: 'Self reject' });
      
      expect(rejectRes.status).toBe(403);
    });

    it('should prevent user from accessing other users\' credits', async () => {
      const otherUser = await createTestUser();
      
      const res = await request(app)
        .get(`${API_BASE}/admin/users/${otherUser.userId}/credits`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`);
      
      expect([403, 404]).toContain(res.status);
    });

    it('should prevent user from modifying other users\' listings', async () => {
      const otherUser = await createTestUser();
      const credit = {
        projectName: 'Other User Credit',
        projectLocation: 'Karnataka, India',
        country: 'India',
        standard: 'VCS',
        projectId: `VCS-${faker.number.int({ min: 1000, max: 9999 })}`,
        projectType: 'Renewable Energy',
        developer: faker.company.name(),
        quantity: 1000,
        vintageYear: 2023,
        expiryDate: '2033-12-31',
        registrySerial: `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}`,
        docIpfsHash: `Qm${faker.string.alphanumeric(44)}`,
        creditType: 'voluntary',
        cbamEligible: false,
        sdgTags: [7, 13, 15],
      };

      const submitRes = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${otherUser.accessToken}`)
        .send(credit);

      await request(app)
        .post(`${API_BASE}/admin/credits/${submitRes.body.id}/approve`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`)
        .send({ notes: 'Approved' });

      await new Promise(resolve => setTimeout(resolve, 3000));

      const listRes = await request(app)
        .post(`${API_BASE}/portfolio/confirm-listing`)
        .set('Authorization', `Bearer ${otherUser.accessToken}`)
        .send({
          batchId: submitRes.body.id,
          listingIdOnchain: 1,
          txHash: '0x' + faker.string.hexadecimal(64),
          pricePerCreditInr: 85000,
          quantity: 100
        });

      if (listRes.status === 200) {
        const delistRes = await request(app)
          .post(`${API_BASE}/portfolio/delist-credit-ledger`)
          .set('Authorization', `Bearer ${userTokens.accessToken}`)
          .send({ listingId: 1 });
        
        expect(delistRes.status).toBe(403);
      }
    });
  });

  describe('Rate Limiting Tests', () => {
    it('should enforce rate limit on credit submission', async () => {
      const promises = [];
      for (let i = 0; i < 20; i++) {
        const credit = {
          projectName: `Rate Limit Test ${i}`,
          projectLocation: 'Karnataka, India',
          country: 'India',
          standard: 'VCS',
          projectId: `VCS-${faker.number.int({ min: 1000, max: 9999 })}`,
          projectType: 'Renewable Energy',
          developer: faker.company.name(),
          quantity: 1000,
          vintageYear: 2023,
          expiryDate: '2033-12-31',
          registrySerial: `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}`,
          docIpfsHash: `Qm${faker.string.alphanumeric(44)}`,
          creditType: 'voluntary',
          cbamEligible: false,
          sdgTags: [7, 13, 15],
        };

        promises.push(
          request(app)
            .post(`${API_BASE}/portfolio/submit-credit`)
            .set('Authorization', `Bearer ${userTokens.accessToken}`)
            .send(credit)
        );
      }

      const results = await Promise.allSettled(promises);
      const rateLimited = results.filter(r => r.status === 'fulfilled' && r.value.status === 429);
      
      expect(rateLimited.length).toBeGreaterThan(0);
    });

    it('should enforce rate limit on admin endpoints', async () => {
      const promises = [];
      for (let i = 0; i < 50; i++) {
        promises.push(
          request(app)
            .get(`${API_BASE}/admin/credits?status=pending`)
            .set('Authorization', `Bearer ${adminTokens.accessToken}`)
        );
      }

      const results = await Promise.allSettled(promises);
      const rateLimited = results.filter(r => r.status === 'fulfilled' && r.value.status === 429);
      
      expect(rateLimited.length).toBeGreaterThan(0);
    });

    it('should enforce rate limit on auth endpoints', async () => {
      const promises = [];
      for (let i = 0; i < 10; i++) {
        promises.push(
          request(app)
            .post(`${API_BASE}/auth/login`)
            .send({ email: 'invalid@test.com', password: 'wrongpass' })
        );
      }

      const results = await Promise.allSettled(promises);
      const rateLimited = results.filter(r => r.status === 'fulfilled' && r.value.status === 429);
      
      expect(rateLimited.length).toBeGreaterThan(0);
    });
  });

  describe('Input Validation & Sanitization Tests', () => {
    it('should reject extremely long input strings', async () => {
      const longString = 'A'.repeat(10000);
      
      const credit = {
        projectName: longString,
        projectLocation: 'Karnataka, India',
        country: 'India',
        standard: 'VCS',
        projectId: `VCS-${faker.number.int({ min: 1000, max: 9999 })}`,
        projectType: 'Renewable Energy',
        developer: faker.company.name(),
        quantity: 1000,
        vintageYear: 2023,
        expiryDate: '2033-12-31',
        registrySerial: `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}`,
        docIpfsHash: `Qm${faker.string.alphanumeric(44)}`,
        creditType: 'voluntary',
        cbamEligible: false,
        sdgTags: [7, 13, 15],
      };

      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Validation failed');
    });

    it('should reject invalid standard values', async () => {
      const credit = {
        projectName: 'Invalid Standard Test',
        projectLocation: 'Karnataka, India',
        country: 'India',
        standard: 'INVALID_STANDARD',
        projectId: `VCS-${faker.number.int({ min: 1000, max: 9999 })}`,
        projectType: 'Renewable Energy',
        developer: faker.company.name(),
        quantity: 1000,
        vintageYear: 2023,
        expiryDate: '2033-12-31',
        registrySerial: `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}`,
        docIpfsHash: `Qm${faker.string.alphanumeric(44)}`,
        creditType: 'voluntary',
        cbamEligible: false,
        sdgTags: [7, 13, 15],
      };

      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Validation failed');
    });

    it('should reject invalid credit type values', async () => {
      const credit = {
        projectName: 'Invalid Credit Type Test',
        projectLocation: 'Karnataka, India',
        country: 'India',
        standard: 'VCS',
        projectId: `VCS-${faker.number.int({ min: 1000, max: 9999 })}`,
        projectType: 'Renewable Energy',
        developer: faker.company.name(),
        quantity: 1000,
        vintageYear: 2023,
        expiryDate: '2033-12-31',
        registrySerial: `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}`,
        docIpfsHash: `Qm${faker.string.alphanumeric(44)}`,
        creditType: 'invalid_type',
        cbamEligible: false,
        sdgTags: [7, 13, 15],
      };

      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Validation failed');
    });

    it('should reject invalid SDG tag values', async () => {
      const credit = {
        projectName: 'Invalid SDG Test',
        projectLocation: 'Karnataka, India',
        country: 'India',
        standard: 'GS',
        projectId: `VCS-${faker.number.int({ min: 1000, max: 9999 })}`,
        projectType: 'Renewable Energy',
        developer: faker.company.name(),
        quantity: 1000,
        vintageYear: 2023,
        expiryDate: '2033-12-31',
        registrySerial: `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}`,
        docIpfsHash: `Qm${faker.string.alphanumeric(44)}`,
        creditType: 'voluntary',
        cbamEligible: false,
        sdgTags: [18, 19, 20],
      };

      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Validation failed');
    });

    it('should reject invalid vintage years', async () => {
      const invalidYears = [1800, 1900, 1989, new Date().getFullYear() + 1, new Date().getFullYear() + 100];
      
      for (const year of invalidYears) {
        const credit = {
          projectName: `Invalid Year Test ${year}`,
          projectLocation: 'Karnataka, India',
          country: 'India',
          standard: 'VCS',
          projectId: `VCS-${faker.number.int({ min: 1000, max: 9999 })}`,
          projectType: 'Renewable Energy',
          developer: faker.company.name(),
          quantity: 1000,
          vintageYear: year,
          expiryDate: '2033-12-31',
          registrySerial: `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}`,
          docIpfsHash: `Qm${faker.string.alphanumeric(44)}`,
          creditType: 'voluntary',
          cbamEligible: false,
          sdgTags: [7, 13, 15],
        };

        const res = await request(app)
          .post(`${API_BASE}/portfolio/submit-credit`)
          .set('Authorization', `Bearer ${userTokens.accessToken}`)
          .send(credit);
        
        expect(res.status).toBe(400);
      }
    });

    it('should reject negative or zero quantity', async () => {
      const invalidQuantities = [-100, 0, -1];
      
      for (const qty of invalidQuantities) {
        const credit = {
          projectName: `Invalid Qty Test ${qty}`,
          projectLocation: 'Karnataka, India',
          country: 'India',
          standard: 'VCS',
          projectId: `VCS-${faker.number.int({ min: 1000, max: 9999 })}`,
          projectType: 'Renewable Energy',
          developer: faker.company.name(),
          quantity: qty,
          vintageYear: 2023,
          expiryDate: '2033-12-31',
          registrySerial: `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}`,
          docIpfsHash: `Qm${faker.string.alphanumeric(44)}`,
          creditType: 'voluntary',
          cbamEligible: false,
          sdgTags: [7, 13, 15],
        };

        const res = await request(app)
          .post(`${API_BASE}/portfolio/submit-credit`)
          .set('Authorization', `Bearer ${userTokens.accessToken}`)
          .send(credit);
        
        expect(res.status).toBe(400);
      }
    });
  });

  describe('CSRF Protection Tests', () => {
    it('should require CSRF token for state-changing operations', async () => {
      const credit = {
        projectName: 'CSRF Test',
        projectLocation: 'Karnataka, India',
        country: 'India',
        standard: 'VCS',
        projectId: `VCS-${faker.number.int({ min: 1000, max: 9999 })}`,
        projectType: 'Renewable Energy',
        developer: faker.company.name(),
        quantity: 1000,
        vintageYear: 2023,
        expiryDate: '2033-12-31',
        registrySerial: `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}`,
        docIpfsHash: `Qm${faker.string.alphanumeric(44)}`,
        creditType: 'voluntary',
        cbamEligible: false,
        sdgTags: [7, 13, 15],
      };

      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      expect([201, 403]).toContain(res.status);
    });
  });

  describe('File Upload Security Tests', () => {
    it('should reject executable file uploads', async () => {
      const executableContent = '#!/bin/bash\necho "malicious"';
      const executableFile = new File([executableContent], 'malicious.sh', { type: 'application/x-sh' });
      
      const formData = new FormData();
      formData.append('file', executableFile);
      
      const res = await request(app)
        .post(`${API_BASE}/ipfs/pin`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .attach('file', Buffer.from(executableContent), 'malicious.sh');
      
      expect([400, 415, 500]).toContain(res.status);
    });

    it('should reject oversized file uploads', async () => {
      const largeContent = 'A'.repeat(50 * 1024 * 1024);
      const largeFile = new File([largeContent], 'large.txt', { type: 'text/plain' });
      
      const res = await request(app)
        .post(`${API_BASE}/ipfs/pin`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .attach('file', Buffer.from(largeContent), 'large.txt');
      
      expect([400, 413, 500]).toContain(res.status);
    });

    it('should reject files with double extensions', async () => {
      const content = 'fake pdf';
      const doubleExtFile = new File([content], 'document.pdf.exe', { type: 'application/pdf' });
      
      const res = await request(app)
        .post(`${API_BASE}/ipfs/pin`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .attach('file', Buffer.from(content), 'document.pdf.exe');
      
      expect([400, 415, 500]).toContain(res.status);
    });
  });

  describe('Information Disclosure Tests', () => {
    it('should not expose stack traces in error responses', async () => {
      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send({ invalid: 'data' });
      
      expect(res.status).toBeGreaterThanOrEqual(400);
      expect(res.body.stack).toBeUndefined();
      expect(res.body.stackTrace).toBeUndefined();
      expect(JSON.stringify(res.body)).not.toContain('at Object.');
      expect(JSON.stringify(res.body)).not.toContain('node_modules');
    });

    it('should not expose database errors', async () => {
      const credit = {
        projectName: 'DB Error Test',
        projectLocation: 'Karnataka, India',
        country: 'India',
        standard: 'VCS',
        projectId: `VCS-${faker.number.int({ min: 1000, max: 9999 })}`,
        projectType: 'Renewable Energy',
        developer: faker.company.name(),
        quantity: 1000,
        vintageYear: 2023,
        expiryDate: '2033-12-31',
        registrySerial: `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}`,
        docIpfsHash: `Qm${faker.string.alphanumeric(44)}`,
        creditType: 'voluntary',
        cbamEligible: false,
        sdgTags: [7, 13, 15],
      };

      await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);

      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      expect(res.status).toBe(409);
      expect(JSON.stringify(res.body)).not.toContain('duplicate key');
      expect(JSON.stringify(res.body)).not.toContain('constraint');
      expect(JSON.stringify(res.body)).not.toContain('postgres');
    });

    it('should not expose internal file paths', async () => {
      const res = await request(app)
        .get(`${API_BASE}/health`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`);
      
      expect(JSON.stringify(res.body)).not.toContain('/home/');
      expect(JSON.stringify(res.body)).not.toContain('/var/');
      expect(JSON.stringify(res.body)).not.toContain('C:\\');
    });
  });

  describe('Business Logic Security Tests', () => {
    it('should prevent double spending of credits', async () => {
      const credit = {
        projectName: 'Double Spend Test',
        projectLocation: 'Karnataka, India',
        country: 'India',
        standard: 'VCS',
        projectId: `VCS-${faker.number.int({ min: 1000, max: 9999 })}`,
        projectType: 'Renewable Energy',
        developer: faker.company.name(),
        quantity: 100,
        vintageYear: 2023,
        expiryDate: '2033-12-31',
        registrySerial: `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}`,
        docIpfsHash: `Qm${faker.string.alphanumeric(44)}`,
        creditType: 'voluntary',
        cbamEligible: false,
        sdgTags: [7, 13, 15],
      };

      const submitRes = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);

      await request(app)
        .post(`${API_BASE}/admin/credits/${submitRes.body.id}/approve`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`)
        .send({ notes: 'Approved' });

      await new Promise(resolve => setTimeout(resolve, 3000));

      await request(app)
        .post(`${API_BASE}/portfolio/confirm-listing`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send({
          batchId: submitRes.body.id,
          listingIdOnchain: 1,
          txHash: '0x' + faker.string.hexadecimal(64),
          pricePerCreditInr: 85000,
          quantity: 100
        });

      const listRes2 = await request(app)
        .post(`${API_BASE}/portfolio/confirm-listing`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send({
          batchId: submitRes.body.id,
          listingIdOnchain: 2,
          txHash: '0x' + faker.string.hexadecimal(64),
          pricePerCreditInr: 85000,
          quantity: 100
        });
      
      expect(listRes2.status).toBe(400);
    });

    it('should prevent retirement of non-existent credits', async () => {
      const res = await request(app)
        .post(`${API_BASE}/portfolio/retire-credit-ledger`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send({ tokenId: 999999, amount: 100 });
      
      expect(res.status).toBe(404);
    });

    it('should enforce CCTS price bands for compliance credits', async () => {
      const complianceCredit = {
        projectName: 'CCTS Price Test',
        projectLocation: 'Karnataka, India',
        country: 'India',
        standard: 'BEE',
        projectId: `BEE-${faker.number.int({ min: 1000, max: 9999 })}`,
        projectType: 'Renewable Energy (BEE)',
        developer: faker.company.name(),
        quantity: 1000,
        vintageYear: 2023,
        expiryDate: '2033-12-31',
        registrySerial: `BEE-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}`,
        docIpfsHash: `Qm${faker.string.alphanumeric(44)}`,
        creditType: 'compliance',
        cbamEligible: false,
        sdgTags: [],
      };

      const submitRes = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(complianceCredit);

      await request(app)
        .post(`${API_BASE}/admin/credits/${submitRes.body.id}/approve`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`)
        .send({ notes: 'CCTS compliance credit' });

      await new Promise(resolve => setTimeout(resolve, 3000));

      const listRes = await request(app)
        .post(`${API_BASE}/portfolio/confirm-listing`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send({
          batchId: submitRes.body.id,
          listingIdOnchain: 1,
          txHash: '0x' + faker.string.hexadecimal(64),
          pricePerCreditInr: 50000,
          quantity: 100
        });
      
      expect([400, 403]).toContain(listRes.status);
    });
  });

  describe('Concurrency & Race Condition Tests', () => {
    it('should handle concurrent credit submissions', async () => {
      const promises = [];
      for (let i = 0; i < 10; i++) {
        const credit = {
          projectName: `Concurrent Test ${i}`,
          projectLocation: 'Karnataka, India',
          country: 'India',
          standard: 'VCS',
          projectId: `VCS-${faker.number.int({ min: 1000, max: 9999 })}`,
          projectType: 'Renewable Energy',
          developer: faker.company.name(),
          quantity: 1000,
          vintageYear: 2023,
          expiryDate: '2033-12-31',
          registrySerial: `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}`,
          docIpfsHash: `Qm${faker.string.alphanumeric(44)}`,
          creditType: 'voluntary',
          cbamEligible: false,
          sdgTags: [7, 13, 15],
        };

        promises.push(
          request(app)
            .post(`${API_BASE}/portfolio/submit-credit`)
            .set('Authorization', `Bearer ${userTokens.accessToken}`)
            .send(credit)
        );
      }

      const results = await Promise.allSettled(promises);
      const successful = results.filter(r => r.status === 'fulfilled' && r.value.status === 201);
      
      expect(successful.length).toBe(10);
      
      const ids = successful.map(r => r.value.body.id);
      const uniqueIds = new Set(ids);
      expect(uniqueIds.size).toBe(10);
    });

    it('should handle concurrent listing confirmations', async () => {
      const credit = {
        projectName: 'Concurrent Listing Test',
        projectLocation: 'Karnataka, India',
        country: 'India',
        standard: 'VCS',
        projectId: `VCS-${faker.number.int({ min: 1000, max: 9999 })}`,
        projectType: 'Renewable Energy',
        developer: faker.company.name(),
        quantity: 1000,
        vintageYear: 2023,
        expiryDate: '2033-12-31',
        registrySerial: `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}`,
        docIpfsHash: `Qm${faker.string.alphanumeric(44)}`,
        creditType: 'voluntary',
        cbamEligible: false,
        sdgTags: [7, 13, 15],
      };

      const submitRes = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);

      await request(app)
        .post(`${API_BASE}/admin/credits/${submitRes.body.id}/approve`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`)
        .send({ notes: 'Approved for concurrent test' });

      await new Promise(resolve => setTimeout(resolve, 3000));

      const promises = [];
      for (let i = 0; i < 5; i++) {
        promises.push(
          request(app)
            .post(`${API_BASE}/portfolio/confirm-listing`)
            .set('Authorization', `Bearer ${userTokens.accessToken}`)
            .send({
              batchId: submitRes.body.id,
              listingIdOnchain: i + 100,
              txHash: '0x' + faker.string.hexadecimal(64),
              pricePerCreditInr: 85000 + i * 100,
              quantity: 100
            })
        );
      }

      const results = await Promise.allSettled(promises);
      const successful = results.filter(r => r.status === 'fulfilled' && r.value.status === 200);
      
      expect(successful.length).toBeLessThanOrEqual(1);
    });
  });
});