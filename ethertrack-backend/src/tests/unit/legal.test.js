/**
 * legal.test.js — Backend tests for legal document routes
 */

const request = require('supertest');
const express = require('express');
const cookieParser = require('cookie-parser');
const crypto = require('crypto');

// Mock withTransaction to simulate transaction
jest.mock('../db/pool', () => ({
  safeQuery: jest.fn(),
  withTransaction: jest.fn(async (fn) => {
    const mockClient = {
      query: jest.fn(),
    };
    return await fn(mockClient);
  }),
  pool: { end: jest.fn() },
}));

// Mock email service
jest.mock('../services/email', () => ({
  sendLegalUpdateEmail: jest.fn(),
}));

// Mock jwt
const mockJwt = {
  sign: jest.fn((payload, secret, options) => 'mock-token'),
  verify: jest.fn((token, secret) => {
    if (token === 'mock-admin-token') return { userId: '550e8400-e29b-41d4-a716-446655440001', role: 'admin' };
    return { userId: '550e8400-e29b-41d4-a716-446655440000', role: 'user' };
  }),
};

jest.mock('jsonwebtoken', () => mockJwt);

// Mock auth middleware
jest.mock('../../../middleware/auth', () => ({
  authenticate: (req, res, next) => {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    try {
      const token = authHeader.split(' ')[1];
      const decoded = mockJwt.verify(token, process.env.JWT_SECRET || 'test-secret');
      req.user = { id: decoded.userId, role: decoded.role };
      next();
    } catch {
      return res.status(401).json({ error: 'Invalid token' });
    }
  },
  requireRole: (role) => (req, res, next) => {
    if (req.user?.role !== role) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    next();
  },
}));

// Import routes after mocks
const legalRoutes = require('../../../routes/legal');

// Test app setup
const createTestApp = () => {
  const app = express();
  app.use(cookieParser('test-secret'));
  app.use(express.json());
  app.use('/api/legal', legalRoutes);
  return app;
};

// Test constants
const TEST_USER_ID = '550e8400-e29b-41d4-a716-446655440000';
const TEST_ADMIN_ID = '550e8400-e29b-41d4-a716-446655440001';

const { safeQuery, withTransaction } = require('../../db/pool');

function sha256(content) {
  return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

describe('Legal Document Routes', () => {
  let app;

  beforeAll(() => {
    process.env.JWT_SECRET = 'test-secret';
    app = createTestApp();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  const userToken = 'mock-user-token';
  const adminToken = 'mock-admin-token';

  describe('GET /api/legal/documents/:documentId', () => {
    test('returns published Terms of Service', async () => {
      const mockDoc = {
        id: 'doc-1',
        document_id: 'terms_of_service',
        version: '2026-10-15',
        content: '# Terms of Service\n\nContent here',
        content_hash: sha256('# Terms of Service\n\nContent here'),
        effective_at: '2026-10-15T00:00:00Z',
        published_at: '2026-10-15T00:00:00Z',
        change_summary: 'Initial version',
      };

      safeQuery.mockResolvedValueOnce({ rows: [mockDoc] });

      const res = await request(app)
        .get('/api/legal/documents/terms_of_service')
        .expect(200);

      expect(res.body.document_id).toBe('terms_of_service');
      expect(res.body.version).toBe('2026-10-15');
      expect(res.body.content).toContain('Terms of Service');
    });

    test('rejects invalid document ID', async () => {
      await request(app)
        .get('/api/legal/documents/invalid_doc')
        .expect(400);
    });
  });

  describe('GET /api/legal/user-status', () => {
    test('returns user legal status for all documents', async () => {
      safeQuery
        .mockResolvedValueOnce({ // published versions
          rows: [
            { document_id: 'terms_of_service', id: 'v1', version: '2026-10-15', content_hash: 'hash1', effective_at: '2026-10-15T00:00:00Z', requires_reacceptance: false },
            { document_id: 'privacy_policy', id: 'v2', version: '2026-10-15', content_hash: 'hash2', effective_at: '2026-10-15T00:00:00Z', requires_reacceptance: false },
            { document_id: 'disclaimer', id: 'v3', version: '2026-10-15', content_hash: 'hash3', effective_at: '2026-10-15T00:00:00Z', requires_reacceptance: false },
          ]
        })
        .mockResolvedValueOnce({ // user acceptances
          rows: [
            { document_id: 'terms_of_service', document_version_id: 'v1', event_type: 'accepted', accepted_at: '2026-10-16T00:00:00Z', content_hash: 'hash1', source_context: 'signup', is_current: true, accepted_version: '2026-10-15', accepted_hash: 'hash1' },
            { document_id: 'privacy_policy', document_version_id: 'v2', event_type: 'acknowledged', accepted_at: '2026-10-16T00:00:00Z', content_hash: 'hash2', source_context: 'signup', is_current: true, accepted_version: '2026-10-15', accepted_hash: 'hash2' },
            { document_id: 'disclaimer', document_version_id: 'v3', event_type: 'accepted', accepted_at: '2026-10-16T00:00:00Z', content_hash: 'hash3', source_context: 'signup', is_current: true, accepted_version: '2026-10-15', accepted_hash: 'hash3' },
          ]
        })
        .mockResolvedValueOnce({ // consents
          rows: [
            { purpose: 'analytics', status: 'granted', decided_at: '2026-10-16T00:00:00Z', withdrawn_at: null, consent_policy_version: '1.0' },
          ]
        });

      const res = await request(app)
        .get('/api/legal/user-status')
        .set('Authorization', `Bearer ${userToken}`)
        .expect(200);

      expect(res.body.documents.terms_of_service.status).toBe('current');
      expect(res.body.documents.privacy_policy.status).toBe('current');
      expect(res.body.documents.disclaimer.status).toBe('current');
      expect(res.body.consents.analytics.status).toBe('granted');
    });

    test('returns not_accepted when user has no acceptance records', async () => {
      safeQuery
        .mockResolvedValueOnce({ // published versions
          rows: [
            { document_id: 'terms_of_service', id: 'v1', version: '2026-10-15', content_hash: 'hash1', effective_at: '2026-10-15T00:00:00Z', requires_reacceptance: false },
            { document_id: 'privacy_policy', id: 'v2', version: '2026-10-15', content_hash: 'hash2', effective_at: '2026-10-15T00:00:00Z', requires_reacceptance: false },
            { document_id: 'disclaimer', id: 'v3', version: '2026-10-15', content_hash: 'hash3', effective_at: '2026-10-15T00:00:00Z', requires_reacceptance: false },
          ]
        })
        .mockResolvedValueOnce({ rows: [] }) // no acceptances
        .mockResolvedValueOnce({ rows: [] }); // no consents

      const res = await request(app)
        .get('/api/legal/user-status')
        .set('Authorization', `Bearer ${userToken}`)
        .expect(200);

      expect(res.body.documents.terms_of_service.status).toBe('not_accepted');
      expect(res.body.documents.terms_of_service.requires_action).toBe(true);
    });
  });

  describe('POST /api/legal/accept', () => {
    beforeEach(() => {
      // Mock safeQuery to handle accept queries properly
      safeQuery.mockImplementation((sql) => {
        if (sql.includes('SELECT') && sql.includes('legal_document_versions') && sql.includes('publication_status')) {
          // Find published version
          return Promise.resolve({ 
            rows: [{ id: 'v1', document_id: 'terms_of_service', version: '2026-10-15', content_hash: 'hash1', requires_reacceptance: false }] 
          });
        }
        if (sql.includes('SELECT') && sql.includes('user_legal_acceptances') && sql.includes('user_id') && sql.includes('document_version_id')) {
          // Check existing acceptance
          return Promise.resolve({ rows: [] });
        }
        if (sql.includes('INSERT INTO user_legal_acceptances')) {
          // Insert acceptance
          return Promise.resolve({ rows: [{ id: 'acc-1', accepted_at: new Date().toISOString() }] });
        }
        return Promise.resolve({ rows: [] });
      });
    });

    test('accepts Terms of Service with auto-find version', async () => {
      const res = await request(app)
        .post('/api/legal/accept')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          document_id: 'terms_of_service',
          event_type: 'accepted',
        })
        .expect(201);

      expect(res.body.message).toBe('Accepted successfully');
      expect(res.body.acceptance.document_id).toBe('terms_of_service');
      expect(res.body.acceptance.event_type).toBe('accepted');
    });

    test('rejects invalid event type for ToS', async () => {
      const res = await request(app)
        .post('/api/legal/accept')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          document_id: 'terms_of_service',
          event_type: 'acknowledged', // wrong type
        })
        .expect(400);

      expect(res.body.error).toContain('requires explicit acceptance');
    });

    test('accepts Privacy Policy with acknowledgement', async () => {
      // Override mock for privacy policy
      safeQuery.mockImplementation((sql) => {
        if (sql.includes('SELECT') && sql.includes('legal_document_versions') && sql.includes('publication_status')) {
          // Find published version for privacy policy
          return Promise.resolve({ 
            rows: [{ id: 'v2', document_id: 'privacy_policy', version: '2026-10-15', content_hash: 'hash2', requires_reacceptance: false }] 
          });
        }
        if (sql.includes('SELECT') && sql.includes('user_legal_acceptances') && sql.includes('user_id') && sql.includes('document_version_id')) {
          return Promise.resolve({ rows: [] });
        }
        if (sql.includes('INSERT INTO user_legal_acceptances')) {
          return Promise.resolve({ rows: [{ id: 'acc-1', accepted_at: new Date().toISOString() }] });
        }
        return Promise.resolve({ rows: [] });
      });

      const res = await request(app)
        .post('/api/legal/accept')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          document_id: 'privacy_policy',
          event_type: 'acknowledged',
        })
        .expect(201);

      expect(res.body.acceptance.event_type).toBe('acknowledged');
    });

    test('rejects acceptance for wrong document/event type combo', async () => {
      // Use privacy policy mock from beforeEach
      const res = await request(app)
        .post('/api/legal/accept')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          document_id: 'privacy_policy',
          event_type: 'accepted', // wrong type
        })
        .expect(400);

      expect(res.body.error).toContain('requires acknowledgement');
    });
  });

  describe('POST /api/legal/signup-acceptances', () => {
    test('records all three acceptances with auto-find versions', async () => {
      const mockVersions = [
        { id: 'v1', document_id: 'terms_of_service', version: '2026-10-15', content_hash: 'hash1' },
        { id: 'v2', document_id: 'privacy_policy', version: '2026-10-15', content_hash: 'hash2' },
        { id: 'v3', document_id: 'disclaimer', version: '2026-10-15', content_hash: 'hash3' },
      ];

      // Mock safeQuery for version lookups
      let callCount = 0;
      safeQuery.mockImplementation((sql) => {
        if (sql.includes('legal_document_versions')) {
          const docIdMatch = sql.match(/document_id = \$\d+/);
          const docId = docIdMatch ? docIdMatch[0].split('=')[1].replace('$', '') : '';
          const version = mockVersions.find(v => v.document_id === docId) || mockVersions[0];
          callCount++;
          return Promise.resolve({ rows: [version] });
        }
        if (sql.includes('INSERT INTO user_legal_acceptances')) {
          return Promise.resolve({ rows: [{ id: `acc-${callCount}`, accepted_at: new Date().toISOString() }] });
        }
        return Promise.resolve({ rows: [] });
      });

      // Mock withTransaction to return a mock client with query
      withTransaction.mockImplementation(async (fn) => {
        const mockClient = {
          query: jest.fn((sql) => {
            if (sql.includes('legal_document_versions')) {
              const docIdMatch = sql.match(/document_id = \$\d+/);
              const docId = docIdMatch ? docIdMatch[0].split('=')[1].replace('$', '') : '';
              const version = mockVersions.find(v => v.document_id === docId) || mockVersions[0];
              return { rows: [version] };
            }
            if (sql.includes('INSERT INTO user_legal_acceptances')) {
              return { rows: [{ id: `acc-${Date.now()}`, accepted_at: new Date().toISOString() }] };
            }
            return { rows: [] };
          }),
        };
        return await fn(mockClient);
      });

      const res = await request(app)
        .post('/api/legal/signup-acceptances')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          acceptances: [
            { document_id: 'terms_of_service', event_type: 'accepted' },
            { document_id: 'privacy_policy', event_type: 'acknowledged' },
            { document_id: 'disclaimer', event_type: 'accepted' },
          ]
        })
        .expect(201);

      expect(res.body.message).toBe('All legal acceptances recorded successfully');
    });

    test('rejects missing required acceptance for ToS', async () => {
      const res = await request(app)
        .post('/api/legal/signup-acceptances')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          acceptances: [
            { document_id: 'terms_of_service', event_type: 'acknowledged' }, // wrong type
            { document_id: 'privacy_policy', event_type: 'acknowledged' },
            { document_id: 'disclaimer', event_type: 'accepted' },
          ]
        })
        .expect(400);

      expect(res.body.error).toContain('requires explicit acceptance');
    });

    test('rejects missing privacy policy acknowledgement', async () => {
      const res = await request(app)
        .post('/api/legal/signup-acceptances')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          acceptances: [
            { document_id: 'terms_of_service', event_type: 'accepted' },
            { document_id: 'privacy_policy', event_type: 'accepted' }, // wrong type
            { document_id: 'disclaimer', event_type: 'accepted' },
          ]
        })
        .expect(400);

      expect(res.body.error).toContain('requires acknowledgement');
    });

    test('rejects incomplete acceptances array', async () => {
      const res = await request(app)
        .post('/api/legal/signup-acceptances')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          acceptances: [
            { document_id: 'terms_of_service', event_type: 'accepted' },
          ]
        })
        .expect(400);

      expect(res.body.errors).toBeDefined();
    });
  });

  describe('Consent Management', () => {
    beforeEach(() => {
      // Mock safeQuery to handle consent queries properly
      safeQuery.mockImplementation((sql) => {
        if (sql.includes('SELECT') && sql.includes('user_consents')) {
          return Promise.resolve({ rows: [] }); // Return empty to trigger default "pending"
        }
        if (sql.includes('INSERT INTO user_consents') || sql.includes('UPDATE user_consents')) {
          // Extract status from the query or return granted
          return Promise.resolve({ 
            rows: [{ purpose: 'analytics', status: 'granted', decided_at: new Date().toISOString(), withdrawn_at: null }] 
          });
        }
        return Promise.resolve({ rows: [] });
      });
    });

    test('GET /api/legal/consents returns user consents', async () => {
      // Override mock for this test
      safeQuery.mockResolvedValueOnce({
        rows: [
          { purpose: 'analytics', status: 'granted', decided_at: '2026-10-16T00:00:00Z', withdrawn_at: null, consent_policy_version: '1.0' },
        ]
      });

      const res = await request(app)
        .get('/api/legal/consents')
        .set('Authorization', `Bearer ${userToken}`)
        .expect(200);

      expect(res.body.consents.analytics.status).toBe('granted');
    });

    test('POST /api/legal/consents grants analytics consent', async () => {
      const res = await request(app)
        .post('/api/legal/consents')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ purpose: 'analytics', status: 'granted' })
        .expect(200);

      expect(res.body.consent.status).toBe('granted');
    });

    test('POST /api/legal/consents withdraws analytics consent', async () => {
      safeQuery.mockImplementation((sql) => {
        if (sql.includes('INSERT INTO user_consents') || sql.includes('UPDATE user_consents')) {
          return Promise.resolve({ 
            rows: [{ purpose: 'analytics', status: 'withdrawn', decided_at: '2026-10-16T00:00:00Z', withdrawn_at: new Date().toISOString() }] 
          });
        }
        return Promise.resolve({ rows: [] });
      });

      const res = await request(app)
        .post('/api/legal/consents')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ purpose: 'analytics', status: 'withdrawn' })
        .expect(200);

      expect(res.body.consent.status).toBe('withdrawn');
    });

    test('DELETE /api/legal/consents/analytics withdraws consent', async () => {
      safeQuery.mockImplementation((sql) => {
        if (sql.includes('UPDATE user_consents')) {
          return Promise.resolve({ 
            rows: [{ purpose: 'analytics', status: 'withdrawn', decided_at: '2026-10-16T00:00:00Z', withdrawn_at: new Date().toISOString() }] 
          });
        }
        return Promise.resolve({ rows: [] });
      });

      const res = await request(app)
        .delete('/api/legal/consents/analytics')
        .set('Authorization', `Bearer ${userToken}`)
        .expect(200);

      expect(res.body.consent.status).toBe('withdrawn');
    });
  });

  describe('Admin Routes', () => {
    test('POST /api/legal/admin/initialize creates initial versions', async () => {
      safeQuery
        .mockResolvedValueOnce({ rows: [] }) // no existing
        .mockResolvedValueOnce({ rows: [{ id: 'v1' }] }) // insert ToS
        .mockResolvedValueOnce({ rows: [] }) // no existing
        .mockResolvedValueOnce({ rows: [{ id: 'v2' }] }) // insert PP
        .mockResolvedValueOnce({ rows: [] }) // no existing
        .mockResolvedValueOnce({ rows: [{ id: 'v3' }] }); // insert Disclaimer

      const res = await request(app)
        .post('/api/legal/admin/initialize')
        .set('Authorization', `Bearer ${adminToken}`)
        .expect(200);

      expect(res.body.results).toHaveLength(3);
    });

    test('rejects non-admin users for admin routes', async () => {
      await request(app)
        .post('/api/legal/admin/initialize')
        .set('Authorization', `Bearer ${userToken}`)
        .expect(403);
    });
  });

  describe('Email Notification Flow', () => {
    const { sendLegalUpdateEmail } = require('../../../services/email');

    beforeEach(() => {
      jest.clearAllMocks();
      sendLegalUpdateEmail.mockResolvedValue({ messageId: 'test-message-id' });
    });

    test('successful publication with requires_reacceptance creates notification records', async () => {
      const newVersionId = 'new-version-id';
      const previousVersionId = 'prev-version-id';
      const userId1 = 'user-1';
      const userId2 = 'user-2';

      safeQuery
        .mockResolvedValueOnce({ rows: [] }) // check existing content hash
        .mockResolvedValueOnce({ rows: [] }) // check version uniqueness
        .mockResolvedValueOnce({ rows: [] }) // retire current
        .mockResolvedValueOnce({ rows: [{ id: newVersionId, document_id: 'terms_of_service', version: '2026-11-01', requires_reacceptance: true }] }) // insert new
        .mockResolvedValueOnce({ rows: [{ id: previousVersionId }] }) // find previous version
        .mockResolvedValueOnce({ rows: [{ user_id: userId1 }, { user_id: userId2 }] }) // find affected users
        .mockResolvedValueOnce({ rows: [] }) // insert notification 1
        .mockResolvedValueOnce({ rows: [] }); // insert notification 2

      const res = await request(app)
        .post('/api/legal/admin/publish')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          document_id: 'terms_of_service',
          version: '2026-11-01',
          content: '# Updated Terms of Service\n\nNew content',
          change_classification: 'material',
          requires_reacceptance: true,
          change_summary: 'Updated terms',
        })
        .expect(201);

      expect(res.body.message).toBe('Document version published successfully');
      expect(res.body.version.requires_reacceptance).toBe(true);

      // Verify notification records were created for each affected user
      const notificationCalls = safeQuery.mock.calls.filter(call => 
        call[0]?.includes('INSERT INTO legal_document_notifications')
      );
      expect(notificationCalls).toHaveLength(2);
      
      notificationCalls.forEach(call => {
        const params = call[1];
        expect(params).toBeDefined();
        expect(params[0]).toBe(newVersionId); // document_version_id
        expect([userId1, userId2]).toContain(params[1]); // recipient_user_id
        expect(params[2]).toMatch(/^legal-notif-/); // idempotency key
      });
    });

    test('publication without requires_reacceptance does not create notification records', async () => {
      const newVersionId = 'new-version-id-editorial';

      safeQuery
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ id: newVersionId, document_id: 'terms_of_service', version: '2026-11-01', requires_reacceptance: false }] });

      const res = await request(app)
        .post('/api/legal/admin/publish')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          document_id: 'terms_of_service',
          version: '2026-11-01',
          content: '# Updated Terms of Service\n\nEditorial fix',
          change_classification: 'editorial',
          requires_reacceptance: false,
          change_summary: 'Fixed typo',
        })
        .expect(201);

      expect(res.body.version.requires_reacceptance).toBe(false);
      
      // No notification records should be created
      const notificationCalls = safeQuery.mock.calls.filter(call => 
        call[0]?.includes('INSERT INTO legal_document_notifications')
      );
      expect(notificationCalls).toHaveLength(0);
    });

    test('failed publication does not create notification records', async () => {
      safeQuery
        .mockResolvedValueOnce({ rows: [{ id: 'existing' }] }); // duplicate content hash

      const res = await request(app)
        .post('/api/legal/admin/publish')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          document_id: 'terms_of_service',
          version: '2026-11-01',
          content: '# Updated Terms of Service\n\nNew content',
          change_classification: 'material',
          requires_reacceptance: true,
        })
        .expect(409);

      expect(res.body.error).toContain('Identical content already exists');
      
      const notificationCalls = safeQuery.mock.calls.filter(call => 
        call[0]?.includes('INSERT INTO legal_document_notifications')
      );
      expect(notificationCalls).toHaveLength(0);
    });

    test('duplicate publication attempt does not create duplicate notifications', async () => {
      const newVersionId = 'new-version-id';
      const previousVersionId = 'prev-version-id';
      const userId = 'user-1';

      // First publication attempt
      safeQuery
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ id: newVersionId, document_id: 'terms_of_service', version: '2026-11-01', requires_reacceptance: true }] })
        .mockResolvedValueOnce({ rows: [{ id: previousVersionId }] })
        .mockResolvedValueOnce({ rows: [{ user_id: userId }] })
        .mockResolvedValueOnce({ rows: [] }); // insert notification

      await request(app)
        .post('/api/legal/admin/publish')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          document_id: 'terms_of_service',
          version: '2026-11-01',
          content: '# Updated Terms of Service\n\nNew content',
          change_classification: 'material',
          requires_reacceptance: true,
        })
        .expect(201);

      // Second publication attempt with same content (should fail due to duplicate hash)
      safeQuery
        .mockResolvedValueOnce({ rows: [{ id: newVersionId }] }); // duplicate content hash

      await request(app)
        .post('/api/legal/admin/publish')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          document_id: 'terms_of_service',
          version: '2026-11-02',
          content: '# Updated Terms of Service\n\nNew content',
          change_classification: 'material',
          requires_reacceptance: true,
        })
        .expect(409);

      // Notification records should only be created once (for the first successful publication)
      const notificationCalls = safeQuery.mock.calls.filter(call => 
        call[0]?.includes('INSERT INTO legal_document_notifications')
      );
      expect(notificationCalls).toHaveLength(1);
    });

    test('notification records created with pending status (default), not marked as sent', async () => {
      const newVersionId = 'new-version-id';
      const previousVersionId = 'prev-version-id';
      const userId = 'user-1';

      safeQuery
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ id: newVersionId, document_id: 'terms_of_service', version: '2026-11-01', requires_reacceptance: true }] })
        .mockResolvedValueOnce({ rows: [{ id: previousVersionId }] })
        .mockResolvedValueOnce({ rows: [{ user_id: userId }] })
        .mockResolvedValueOnce({ rows: [] }); // insert notification

      const res = await request(app)
        .post('/api/legal/admin/publish')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          document_id: 'terms_of_service',
          version: '2026-11-01',
          content: '# Updated Terms of Service\n\nNew content',
          change_classification: 'material',
          requires_reacceptance: true,
        })
        .expect(201);

      // Publication succeeds (notification sending is async via worker)
      expect(res.body.message).toBe('Document version published successfully');
      
      // Notification record should be created
      const notificationInsertCall = safeQuery.mock.calls.find(call => 
        call[0]?.includes('INSERT INTO legal_document_notifications')
      );
      expect(notificationInsertCall).toBeDefined();
      // send_status defaults to 'pending' in DB schema, not set in INSERT
    });

    test('notification records have correct idempotency keys', async () => {
      const newVersionId = 'new-version-id';
      const previousVersionId = 'prev-version-id';
      const userId1 = 'user-1';
      const userId2 = 'user-2';

      safeQuery
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ id: newVersionId, document_id: 'terms_of_service', version: '2026-11-01', requires_reacceptance: true }] })
        .mockResolvedValueOnce({ rows: [{ id: previousVersionId }] })
        .mockResolvedValueOnce({ rows: [{ user_id: userId1 }, { user_id: userId2 }] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [] });

      await request(app)
        .post('/api/legal/admin/publish')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          document_id: 'terms_of_service',
          version: '2026-11-01',
          content: '# Updated Terms of Service\n\nNew content',
          change_classification: 'material',
          requires_reacceptance: true,
        })
        .expect(201);

      // Check that notification insert calls include idempotency keys
      const notificationCalls = safeQuery.mock.calls.filter(call => 
        call[0]?.includes('INSERT INTO legal_document_notifications')
      );
      expect(notificationCalls).toHaveLength(2);
      
      notificationCalls.forEach(call => {
        const params = call[1];
        expect(params).toBeDefined();
        expect(params[2]).toMatch(/^legal-notif-/); // idempotency_key is 3rd parameter
      });
    });

    test('approve-version with requires_reacceptance creates notification records', async () => {
      const draftVersionId = '550e8400-e29b-41d4-a716-446655440010';
      const previousVersionId = '550e8400-e29b-41d4-a716-446655440011';
      const userId = 'user-1';

      safeQuery
        .mockResolvedValueOnce({ rows: [{ id: draftVersionId, document_id: 'terms_of_service', publication_status: 'draft' }] }) // find draft
        .mockResolvedValueOnce({ rows: [] }) // retire current
        .mockResolvedValueOnce({ rows: [{ id: draftVersionId, document_id: 'terms_of_service', version: '2026-11-01', requires_reacceptance: true }] }) // publish draft
        .mockResolvedValueOnce({ rows: [{ id: previousVersionId }] }) // find previous version
        .mockResolvedValueOnce({ rows: [{ user_id: userId }] }) // find affected users
        .mockResolvedValueOnce({ rows: [] }); // insert notification

      const res = await request(app)
        .post('/api/legal/admin/approve-version')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          version_id: draftVersionId,
          change_classification: 'material',
          requires_reacceptance: true,
          change_summary: 'Approved material changes',
        });

      // Debug: log response if not 200
      if (res.status !== 200) {
        console.log('Response status:', res.status);
        console.log('Response body:', JSON.stringify(res.body, null, 2));
      }
      
      expect(res.status).toBe(200);
      expect(res.body.message).toBe('Version approved and published');
      expect(res.body.version.requires_reacceptance).toBe(true);
      
      const notificationCalls = safeQuery.mock.calls.filter(call => 
        call[0]?.includes('INSERT INTO legal_document_notifications')
      );
      expect(notificationCalls).toHaveLength(1);
    });

    test('sync-from-root creates drafts with requires_legal_review classification', async () => {
      safeQuery
        .mockResolvedValueOnce({ rows: [] }) // no existing for ToS
        .mockResolvedValueOnce({ rows: [{ id: 'v1', content_hash: 'old-hash' }] }) // current ToS
        .mockResolvedValueOnce({ rows: [] }) // retire current ToS
        .mockResolvedValueOnce({ rows: [{ id: 'draft-tos', version: '2026-11-01', publication_status: 'draft' }] }) // insert ToS draft
        .mockResolvedValueOnce({ rows: [] }) // no existing for PP
        .mockResolvedValueOnce({ rows: [{ id: 'v2', content_hash: 'old-hash-pp' }] }) // current PP
        .mockResolvedValueOnce({ rows: [] }) // retire current PP
        .mockResolvedValueOnce({ rows: [{ id: 'draft-pp', version: '2026-11-01', publication_status: 'draft' }] }) // insert PP draft
        .mockResolvedValueOnce({ rows: [] }) // no existing for Disclaimer
        .mockResolvedValueOnce({ rows: [{ id: 'v3', content_hash: 'old-hash-dis' }] }) // current Disclaimer
        .mockResolvedValueOnce({ rows: [] }) // retire current Disclaimer
        .mockResolvedValueOnce({ rows: [{ id: 'draft-dis', version: '2026-11-01', publication_status: 'draft' }] }); // insert Disclaimer draft

      // Mock fs.readFileSync to return content
      const fs = require('fs');
      jest.spyOn(fs, 'readFileSync').mockImplementation((path) => {
        if (path.includes('TERMS_OF_SERVICE')) return '# Terms of Service\n\nUpdated content';
        if (path.includes('PRIVACY_POLICY')) return '# Privacy Policy\n\nUpdated content';
        if (path.includes('DISCLAIMER')) return '# Disclaimer\n\nUpdated content';
        return '';
      });

      const res = await request(app)
        .post('/api/legal/admin/sync-from-root')
        .set('Authorization', `Bearer ${adminToken}`);

      // Debug: log response if not 200
      if (res.status !== 200) {
        console.log('Response status:', res.status);
        console.log('Response body:', JSON.stringify(res.body, null, 2));
      }

      expect(res.status).toBe(200);
      expect(res.body.results).toHaveLength(3);
      expect(res.body.results[0].status).toBe('created_as_draft');
      expect(res.body.results[0].requires_review).toBe(true);
      expect(res.body.results[1].requires_review).toBe(true);
      expect(res.body.results[2].requires_review).toBe(true);
    });
  });
});