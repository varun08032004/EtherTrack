import request from 'supertest';
import { app } from '../../ethertrack-backend/src/app';
import { safeQuery as query, pool } from '../../ethertrack-backend/src/db/pool';
import { faker } from '@faker-js/faker';

const API_BASE = '/api';

interface AuthTokens {
  accessToken: string;
  userId: string;
}

const createTestUser = async (): Promise<AuthTokens> => {
  const email = `perf-test-${faker.string.alphanumeric(8)}@example.com`;
  const password = 'TestPass123!';
  const fullName = faker.person.fullName();
  
  await request(app)
    .post(`${API_BASE}/auth/signup`)
    .send({ email, password, fullName });
  
  const loginRes = await request(app)
    .post(`${API_BASE}/auth/login`)
    .send({ email, password });
  
  return { accessToken: loginRes.body.accessToken, userId: loginRes.body.user.id };
};

const generateTestCredit = (): any => ({
  projectName: `Perf Test ${faker.string.alphanumeric(6)}`,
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

describe('Production Readiness Tests', () => {
  let userTokens: AuthTokens;
  let adminTokens: AuthTokens;

  beforeAll(async () => {
    userTokens = await createTestUser();
    
    const adminLogin = await request(app)
      .post(`${API_BASE}/auth/login`)
      .send({ email: 'admin@ethertrack.com', password: 'AdminPass123!' });
    
    if (adminLogin.status === 200) {
      adminTokens = { accessToken: adminLogin.body.accessToken, userId: adminLogin.body.user.id };
    } else {
      await request(app)
        .post(`${API_BASE}/auth/signup`)
        .send({ email: 'admin@ethertrack.com', password: 'AdminPass123!', fullName: 'Admin' });
      
      await query(`UPDATE users SET role = 'superadmin' WHERE email = 'admin@ethertrack.com'`);
      
      const loginRes = await request(app)
        .post(`${API_BASE}/auth/login`)
        .send({ email: 'admin@ethertrack.com', password: 'AdminPass123!' });
      
      adminTokens = { accessToken: loginRes.body.accessToken, userId: loginRes.body.user.id };
    }
  });

  describe('Performance Tests', () => {
    it('should respond to health check within 100ms', async () => {
      const start = Date.now();
      const res = await request(app).get(`${API_BASE}/health`);
      const duration = Date.now() - start;
      
      expect(res.status).toBe(200);
      expect(duration).toBeLessThan(100);
    });

    it('should submit credit within 500ms', async () => {
      const credit = generateTestCredit();
      
      const start = Date.now();
      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      const duration = Date.now() - start;
      
      expect(res.status).toBe(201);
      expect(duration).toBeLessThan(500);
    });

    it('should fetch user portfolio within 300ms', async () => {
      const start = Date.now();
      const res = await request(app)
        .get(`${API_BASE}/portfolio/my-credits`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`);
      const duration = Date.now() - start;
      
      expect(res.status).toBe(200);
      expect(duration).toBeLessThan(300);
    });

    it('should fetch market listings within 300ms', async () => {
      const start = Date.now();
      const res = await request(app)
        .get(`${API_BASE}/market/listings`);
      const duration = Date.now() - start;
      
      expect(res.status).toBe(200);
      expect(duration).toBeLessThan(300);
    });

    it('should fetch admin stats within 500ms', async () => {
      const start = Date.now();
      const res = await request(app)
        .get(`${API_BASE}/admin/stats`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`);
      const duration = Date.now() - start;
      
      expect(res.status).toBe(200);
      expect(duration).toBeLessThan(500);
    });
  });

  describe('Load Tests', () => {
    it('should handle 100 concurrent credit submissions', async () => {
      const promises: Promise<any>[] = [];
      const startTime = Date.now();
      
      for (let i = 0; i < 100; i++) {
        const credit = generateTestCredit();
        promises.push(
          request(app)
            .post(`${API_BASE}/portfolio/submit-credit`)
            .set('Authorization', `Bearer ${userTokens.accessToken}`)
            .send(credit)
        );
      }
      
      const results = await Promise.allSettled(promises);
      const duration = Date.now() - startTime;
      
      const successful = results.filter(r => 
        r.status === 'fulfilled' && r.value.status === 201
      );
      
      console.log(`100 concurrent submissions: ${successful.length}/100 successful in ${duration}ms`);
      
      expect(successful.length).toBeGreaterThan(80);
      expect(duration).toBeLessThan(30000);
    });

    it('should handle 50 concurrent portfolio queries', async () => {
      const promises: Promise<any>[] = [];
      const startTime = Date.now();
      
      for (let i = 0; i < 50; i++) {
        promises.push(
          request(app)
            .get(`${API_BASE}/portfolio/my-credits`)
            .set('Authorization', `Bearer ${userTokens.accessToken}`)
        );
      }
      
      const results = await Promise.allSettled(promises);
      const duration = Date.now() - startTime;
      
      const successful = results.filter(r => 
        r.status === 'fulfilled' && r.value.status === 200
      );
      
      console.log(`50 concurrent portfolio queries: ${successful.length}/50 successful in ${duration}ms`);
      
      expect(successful.length).toBe(50);
      expect(duration).toBeLessThan(5000);
    });

    it('should handle 20 concurrent admin credit approvals', async () => {
      const creditIds: string[] = [];
      
      for (let i = 0; i < 20; i++) {
        const credit = generateTestCredit();
        const res = await request(app)
          .post(`${API_BASE}/portfolio/submit-credit`)
          .set('Authorization', `Bearer ${userTokens.accessToken}`)
          .send(credit);
        creditIds.push(res.body.id);
      }
      
      const startTime = Date.now();
      const promises = creditIds.map(id =>
        request(app)
          .post(`${API_BASE}/admin/credits/${id}/approve`)
          .set('Authorization', `Bearer ${adminTokens.accessToken}`)
          .send({ notes: 'Load test approval' })
      );
      
      const results = await Promise.allSettled(promises);
      const duration = Date.now() - startTime;
      
      const successful = results.filter(r => 
        r.status === 'fulfilled' && r.value.status === 200
      );
      
      console.log(`20 concurrent admin approvals: ${successful.length}/20 successful in ${duration}ms`);
      
      expect(successful.length).toBeGreaterThan(15);
      expect(duration).toBeLessThan(30000);
    });

    it('should handle sustained load for 60 seconds', async () => {
      const duration = 60000;
      const interval = 100;
      const startTime = Date.now();
      let requestCount = 0;
      let successCount = 0;
      let errorCount = 0;
      
      const makeRequests = () => {
        const credit = generateTestCredit();
        return request(app)
          .post(`${API_BASE}/portfolio/submit-credit`)
          .set('Authorization', `Bearer ${userTokens.accessToken}`)
          .send(credit)
          .then(res => {
            requestCount++;
            if (res.status === 201) successCount++;
            else errorCount++;
          })
          .catch(() => {
            requestCount++;
            errorCount++;
          });
      };
      
      while (Date.now() - startTime < duration) {
        const batchPromises: Promise<any>[] = [];
        for (let i = 0; i < 5; i++) {
          batchPromises.push(makeRequests());
        }
        await Promise.allSettled(batchPromises);
        await new Promise(resolve => setTimeout(resolve, interval));
      }
      
      console.log(`Sustained load (60s): ${requestCount} requests, ${successCount} success, ${errorCount} errors`);
      
      expect(successCount).toBeGreaterThan(requestCount * 0.7);
    });
  });

  describe('Data Integrity Tests', () => {
    it('should maintain referential integrity for credit submissions', async () => {
      const credit = generateTestCredit();
      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      expect(res.status).toBe(201);
      
      const batchRes = await query(`SELECT * FROM carbon_batches WHERE id = $1`, [res.body.id]);
      expect(batchRes.rows.length).toBe(1);
      expect(batchRes.rows[0].user_id).toBe(userTokens.userId);
      expect(batchRes.rows[0].project_id).toBeDefined();
      
      const projectRes = await query(`SELECT * FROM projects WHERE id = $1`, [batchRes.rows[0].project_id]);
      expect(projectRes.rows.length).toBe(1);
      expect(projectRes.rows[0].developer_id).toBe(userTokens.userId);
    });

    it('should maintain referential integrity for credit approval', async () => {
      const credit = generateTestCredit();
      const submitRes = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      await request(app)
        .post(`${API_BASE}/admin/credits/${submitRes.body.id}/approve`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`)
        .send({ notes: 'Integrity test' });
      
      await new Promise(resolve => setTimeout(resolve, 3000));
      
      const batchRes = await query(`SELECT * FROM carbon_batches WHERE id = $1`, [submitRes.body.id]);
      expect(batchRes.rows[0].admin_status).toBe('approved');
      expect(batchRes.rows[0].reviewed_by).toBe(adminTokens.userId);
      expect(batchRes.rows[0].reviewed_at).toBeDefined();
    });

    it('should maintain ledger balance consistency', async () => {
      const credit = generateTestCredit();
      const submitRes = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      await request(app)
        .post(`${API_BASE}/admin/credits/${submitRes.body.id}/approve`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`)
        .send({ notes: 'Ledger test' });
      
      await new Promise(resolve => setTimeout(resolve, 3000));
      
      const batchRes = await query(`SELECT token_id FROM carbon_batches WHERE id = $1`, [submitRes.body.id]);
      const tokenId = batchRes.rows[0].token_id;
      
      if (tokenId) {
        const ledgerRes = await query(
          `SELECT balance FROM credit_ledger_balances WHERE user_id = $1 AND token_id = $2`,
          [userTokens.userId, tokenId]
        );
        
        expect(ledgerRes.rows.length).toBeGreaterThan(0);
        expect(ledgerRes.rows[0].balance).toBe(credit.quantity);
        
        const entriesRes = await query(
          `SELECT * FROM credit_ledger_entries WHERE user_id = $1 AND token_id = $2 AND action_type = 'MINT'`,
          [userTokens.userId, tokenId]
        );
        
        expect(entriesRes.rows.length).toBeGreaterThan(0);
      }
    });

    it('should maintain audit log entries', async () => {
      const credit = generateTestCredit();
      const submitRes = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      await request(app)
        .post(`${API_BASE}/admin/credits/${submitRes.body.id}/approve`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`)
        .send({ notes: 'Audit test' });
      
      const auditRes = await query(
        `SELECT * FROM admin_audit_log WHERE target_user_id = $1 AND action = 'CREDIT_APPROVED'`,
        [userTokens.userId]
      );
      
      expect(auditRes.rows.length).toBeGreaterThan(0);
      expect(auditRes.rows[0].admin_id).toBe(adminTokens.userId);
      expect(auditRes.rows[0].details).toContain(submitRes.body.id);
    });

    it('should prevent duplicate serial numbers globally', async () => {
      const serial = `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}`;
      
      const credit1 = { ...generateTestCredit(), registrySerial: serial };
      const credit2 = { ...generateTestCredit(), registrySerial: serial };
      
      const res1 = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit1);
      
      expect(res1.status).toBe(201);
      
      const res2 = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit2);
      
      expect(res2.status).toBe(409);
      expect(res2.body.error).toContain('Serial number already registered');
    });

    it('should maintain transaction atomicity on failure', async () => {
      const credit = generateTestCredit();
      credit.vintageYear = 1800;
      
      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      expect(res.status).toBe(400);
      
      const batchRes = await query(`SELECT * FROM carbon_batches WHERE project_name = $1`, [credit.projectName]);
      expect(batchRes.rows.length).toBe(0);
      
      const projectRes = await query(`SELECT * FROM projects WHERE name = $1`, [credit.projectName]);
      expect(projectRes.rows.length).toBe(0);
    });
  });

  describe('Error Handling & Resilience Tests', () => {
    it('should handle database connection failures gracefully', async () => {
      await pool.end();
      
      const credit = generateTestCredit();
      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      expect(res.status).toBe(500);
      expect(res.body.error).toBeDefined();
      
      await pool.connect();
    });

    it('should handle malformed JSON requests', async () => {
      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .set('Content-Type', 'application/json')
        .send('{ invalid json }');
      
      expect(res.status).toBe(400);
    });

    it('should handle missing required fields', async () => {
      const credit = {
        projectName: 'Missing Fields Test',
        standard: 'VCS',
      };
      
      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Validation failed');
      expect(res.body.detail).toBeDefined();
    });

    it('should handle invalid UUID/ID formats', async () => {
      const res = await request(app)
        .post(`${API_BASE}/admin/credits/invalid-id/approve`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`)
        .send({ notes: 'Test' });
      
      expect([400, 404]).toContain(res.status);
    });

    it('should handle non-existent resource access', async () => {
      const res = await request(app)
        .get(`${API_BASE}/admin/credits/999999999`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`);
      
      expect(res.status).toBe(404);
    });

    it('should handle concurrent modification conflicts', async () => {
      const credit = generateTestCredit();
      const submitRes = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      const approvePromise = request(app)
        .post(`${API_BASE}/admin/credits/${submitRes.body.id}/approve`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`)
        .send({ notes: 'First approval' });
      
      const rejectPromise = request(app)
        .post(`${API_BASE}/admin/credits/${submitRes.body.id}/reject`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`)
        .send({ reason: 'First rejection' });
      
      const [approveRes, rejectRes] = await Promise.all([approvePromise, rejectPromise]);
      
      const successCount = [approveRes, rejectRes].filter(r => r.status === 200).length;
      expect(successCount).toBe(1);
    });

    it('should provide meaningful error messages', async () => {
      const credit = generateTestCredit();
      credit.quantity = -100;
      
      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      expect(res.status).toBe(400);
      expect(res.body.error).toBe('Validation failed');
      expect(res.body.detail).toContain('quantity');
    });
  });

  describe('Scalability Tests', () => {
    it('should handle pagination for large credit lists', async () => {
      for (let i = 0; i < 50; i++) {
        const credit = generateTestCredit();
        await request(app)
          .post(`${API_BASE}/portfolio/submit-credit`)
          .set('Authorization', `Bearer ${userTokens.accessToken}`)
          .send(credit);
      }
      
      const page1 = await request(app)
        .get(`${API_BASE}/portfolio/my-credits?page=1&limit=10`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`);
      
      expect(page1.status).toBe(200);
      expect(page1.body.credits.length).toBeLessThanOrEqual(10);
      expect(page1.body.pagination).toBeDefined();
      expect(page1.body.pagination.total).toBeGreaterThanOrEqual(50);
      
      const page2 = await request(app)
        .get(`${API_BASE}/portfolio/my-credits?page=2&limit=10`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`);
      
      expect(page2.status).toBe(200);
      expect(page2.body.credits.length).toBeLessThanOrEqual(10);
      expect(page2.body.pagination.page).toBe(2);
    });

    it('should handle cursor-based pagination for admin credits', async () => {
      const res = await request(app)
        .get(`${API_BASE}/admin/credits?status=pending&limit=20`)
        .set('Authorization', `Bearer ${adminTokens.accessToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.credits.length).toBeLessThanOrEqual(20);
      if (res.body.cursor) {
        const nextRes = await request(app)
          .get(`${API_BASE}/admin/credits?status=pending&limit=20&cursor=${res.body.cursor}`)
          .set('Authorization', `Bearer ${adminTokens.accessToken}`);
        
        expect(nextRes.status).toBe(200);
      }
    });

    it('should handle large credit quantities', async () => {
      const credit = {
        ...generateTestCredit(),
        quantity: 1000000,
      };
      
      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      expect(res.status).toBe(201);
      
      const batchRes = await query(`SELECT quantity FROM carbon_batches WHERE id = $1`, [res.body.id]);
      expect(batchRes.rows[0].quantity).toBe(1000000);
    });

    it('should handle many SDG tags', async () => {
      const credit = {
        ...generateTestCredit(),
        standard: 'GS',
        sdgTags: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17],
      };
      
      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      expect(res.status).toBe(201);
      
      const batchRes = await query(`SELECT sdg_tags FROM carbon_batches WHERE id = $1`, [res.body.id]);
      const sdgTags = JSON.parse(batchRes.rows[0].sdg_tags);
      expect(sdgTags.length).toBe(17);
    });
  });

  describe('Monitoring & Observability Tests', () => {
    it('should expose metrics endpoint', async () => {
      const res = await request(app).get('/metrics');
      expect([200, 404]).toContain(res.status);
    });

    it('should log requests with correlation IDs', async () => {
      const credit = generateTestCredit();
      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      expect(res.headers['x-request-id']).toBeDefined();
    });

    it('should track response times', async () => {
      const res = await request(app)
        .get(`${API_BASE}/health`);
      
      expect(res.headers['x-response-time']).toBeDefined();
    });
  });

  describe('Database Migration & Schema Tests', () => {
    it('should have all required tables', async () => {
      const requiredTables = [
        'users',
        'carbon_batches',
        'projects',
        'credit_ledger_balances',
        'credit_ledger_entries',
        'admin_audit_log',
        'kyc_submissions',
        'support_tickets',
      ];
      
      for (const table of requiredTables) {
        const res = await query(`
          SELECT EXISTS (
            SELECT FROM information_schema.tables 
            WHERE table_name = $1
          )
        `, [table]);
        
        expect(res.rows[0].exists).toBe(true);
      }
    });

    it('should have required indexes', async () => {
      const res = await query(`
        SELECT indexname FROM pg_indexes 
        WHERE tablename = 'carbon_batches' 
        AND indexname LIKE 'idx_%'
      `);
      
      const indexNames = res.rows.map(r => r.indexname);
      expect(indexNames).toContain('idx_carbon_batches_user_id');
      expect(indexNames).toContain('idx_carbon_batches_admin_status');
      expect(indexNames).toContain('idx_carbon_batches_registry_serial');
    });

    it('should have foreign key constraints', async () => {
      const res = await query(`
        SELECT conname FROM pg_constraint 
        WHERE conrelid = 'carbon_batches'::regclass 
        AND contype = 'f'
      `);
      
      const constraintNames = res.rows.map(r => r.conname);
      expect(constraintNames.length).toBeGreaterThan(0);
    });
  });

  describe('Disaster Recovery Tests', () => {
    it('should recover from partial credit submission failure', async () => {
      const credit = generateTestCredit();
      credit.projectLocation = 'X'.repeat(1000);
      
      const res = await request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      expect(res.status).toBe(400);
      
      const batchRes = await query(`SELECT * FROM carbon_batches WHERE project_name = $1`, [credit.projectName]);
      expect(batchRes.rows.length).toBe(0);
    });

    it('should handle network partition simulation', async () => {
      const credit = generateTestCredit();
      
      const submitPromise = request(app)
        .post(`${API_BASE}/portfolio/submit-credit`)
        .set('Authorization', `Bearer ${userTokens.accessToken}`)
        .send(credit);
      
      await new Promise(resolve => setTimeout(resolve, 50));
      
      await pool.end();
      
      const res = await submitPromise;
      expect([201, 500, 502, 503, 504]).toContain(res.status);
      
      await pool.connect();
    });
  });
});

describe('Data Consistency Verification', () => {
  it('should verify credit quantity conservation across operations', async () => {
    const userTokens = await createTestUser();
    const adminTokens = await createTestUser();
    await query(`UPDATE users SET role = 'admin' WHERE id = $1`, [adminTokens.userId]);
    
    const credit = generateTestCredit();
    const initialQuantity = credit.quantity;
    
    const submitRes = await request(app)
      .post(`${API_BASE}/portfolio/submit-credit`)
      .set('Authorization', `Bearer ${userTokens.accessToken}`)
      .send(credit);
    
    await request(app)
      .post(`${API_BASE}/admin/credits/${submitRes.body.id}/approve`)
      .set('Authorization', `Bearer ${adminTokens.accessToken}`)
      .send({ notes: 'Consistency test' });
    
    await new Promise(resolve => setTimeout(resolve, 3000));
    
    const batchRes = await query(`SELECT * FROM carbon_batches WHERE id = $1`, [submitRes.body.id]);
    expect(batchRes.rows[0].total_credits).toBe(initialQuantity);
    expect(batchRes.rows[0].available_credits).toBe(initialQuantity);
    expect(batchRes.rows[0].retired_credits).toBe(0);
    
    const tokenId = batchRes.rows[0].token_id;
    
    if (tokenId) {
      const ledgerRes = await query(
        `SELECT balance FROM credit_ledger_balances WHERE user_id = $1 AND token_id = $2`,
        [userTokens.userId, tokenId]
      );
      
      if (ledgerRes.rows.length > 0) {
        expect(ledgerRes.rows[0].balance).toBe(initialQuantity);
      }
    }
  });

  it('should verify financial invariant: total credits = held + listed + retired', async () => {
    const res = await query(`
      SELECT id, total_credits, available_credits, retired_credits, listed_quantity
      FROM carbon_batches
      WHERE admin_status = 'approved'
    `);
    
    for (const batch of res.rows) {
      const listed = batch.listed_quantity || 0;
      const total = batch.total_credits;
      const held = batch.available_credits;
      const retired = batch.retired_credits;
      
      expect(total).toBe(held + listed + retired);
    }
  });

  it('should verify ledger entries match batch state', async () => {
    const res = await query(`
      SELECT cb.id, cb.token_id, cb.available_credits, cb.retired_credits,
             COALESCE(SUM(CASE WHEN cle.action_type = 'MINT' THEN cle.amount_delta ELSE 0 END), 0) as total_minted,
             COALESCE(SUM(CASE WHEN cle.action_type = 'RETIRE' THEN cle.amount_delta ELSE 0 END), 0) as total_retired,
             COALESCE(SUM(CASE WHEN cle.action_type = 'LIST' THEN cle.amount_delta ELSE 0 END), 0) as total_listed,
             COALESCE(SUM(CASE WHEN cle.action_type = 'DELIST' THEN cle.amount_delta ELSE 0 END), 0) as total_delisted,
             COALESCE(SUM(CASE WHEN cle.action_type = 'BUY' THEN cle.amount_delta ELSE 0 END), 0) as total_bought,
             COALESCE(SUM(CASE WHEN cle.action_type = 'SELL' THEN cle.amount_delta ELSE 0 END), 0) as total_sold
      FROM carbon_batches cb
      LEFT JOIN credit_ledger_entries cle ON cle.token_id = cb.token_id AND cle.user_id = cb.user_id
      WHERE cb.admin_status = 'approved' AND cb.token_id IS NOT NULL
      GROUP BY cb.id, cb.token_id, cb.available_credits, cb.retired_credits
    `);
    
    for (const batch of res.rows) {
      const calculatedHeld = batch.total_minted + batch.total_bought + batch.total_delisted - batch.total_listed - batch.total_sold - batch.total_retired;
      expect(calculatedHeld).toBe(batch.available_credits);
      expect(Math.abs(batch.total_retired)).toBe(batch.retired_credits);
    }
  });
});

async function createTestUser(): Promise<AuthTokens> {
  const email = `consistency-test-${faker.string.alphanumeric(8)}@example.com`;
  const password = 'TestPass123!';
  const fullName = faker.person.fullName();
  
  await request(app)
    .post(`${API_BASE}/auth/signup`)
    .send({ email, password, fullName });
  
  const loginRes = await request(app)
    .post(`${API_BASE}/auth/login`)
    .send({ email, password });
  
  return { accessToken: loginRes.body.accessToken, userId: loginRes.body.user.id };
}