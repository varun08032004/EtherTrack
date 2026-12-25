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
jest.mock('../../middleware/auth', () => ({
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
const legalRoutes = require('../../routes/legal');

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

const { safeQuery, withTransaction } = require('../db/pool');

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
    test('accepts Terms of Service with auto-find version', async () => {
      const mockVersion = {
        id: 'v1',
        document_id: 'terms_of_service',
        version: '2026-10-15',
        content_hash: 'hash1',
        requires_reacceptance: false,
      };

      safeQuery
        .mockResolvedValueOnce({ rows: [mockVersion] }) // find version
        .mockResolvedValueOnce({ rows: [] }) // check existing
        .mockResolvedValueOnce({ rows: [{ id: 'acc-1', accepted_at: new Date().toISOString() }] }); // insert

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
      // First mock returns version for lookup
      const mockVersion = {
        id: 'v1',
        document_id: 'terms_of_service',
        version: '2026-10-15',
        content_hash: 'hash1',
        requires_reacceptance: false,
      };
      // Need 3 mocks: find version, check existing (won't be called due to early return), insert (won't be called)
      safeQuery
        .mockResolvedValueOnce({ rows: [mockVersion] }) // find version
        .mockResolvedValueOnce({ rows: [] }) // check existing
        .mockResolvedValueOnce({ rows: [{ id: 'acc-1', accepted_at: new Date().toISOString() }] }); // insert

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
      const mockVersion = {
        id: 'v2',
        document_id: 'privacy_policy',
        version: '2026-10-15',
        content_hash: 'hash2',
        requires_reacceptance: false,
      };

      safeQuery
        .mockResolvedValueOnce({ rows: [mockVersion] })
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({ rows: [{ id: 'acc-1', accepted_at: new Date().toISOString() }] });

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
      // First mock returns version for lookup
      const mockVersion = {
        id: 'v2',
        document_id: 'privacy_policy',
        version: '2026-10-15',
        content_hash: 'hash2',
        requires_reacceptance: false,
      };
      // Need 3 mocks: find version, check existing, insert (won't be called due to early return)
      safeQuery
        .mockResolvedValueOnce({ rows: [mockVersion] }) // find version
        .mockResolvedValueOnce({ rows: [] }) // check existing
        .mockResolvedValueOnce({ rows: [{ id: 'acc-1', accepted_at: new Date().toISOString() }] }); // insert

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
    test('GET /api/legal/consents returns user consents', async () => {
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
      safeQuery.mockResolvedValueOnce({
        rows: [{ purpose: 'analytics', status: 'granted', decided_at: new Date().toISOString(), withdrawn_at: null }]
      });

      const res = await request(app)
        .post('/api/legal/consents')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ purpose: 'analytics', status: 'granted' })
        .expect(200);

      expect(res.body.consent.status).toBe('granted');
    });

    test('POST /api/legal/consents withdraws analytics consent', async () => {
      safeQuery.mockResolvedValueOnce({
        rows: [{ purpose: 'analytics', status: 'withdrawn', decided_at: '2026-10-16T00:00:00Z', withdrawn_at: new Date().toISOString() }]
      });

      const res = await request(app)
        .post('/api/legal/consents')
        .set('Authorization', `Bearer ${userToken}`)
        .send({ purpose: 'analytics', status: 'withdrawn' })
        .expect(200);

      expect(res.body.consent.status).toBe('withdrawn');
    });

    test('DELETE /api/legal/consents/analytics withdraws consent', async () => {
      safeQuery.mockResolvedValueOnce({
        rows: [{ purpose: 'analytics', status: 'withdrawn', decided_at: '2026-10-16T00:00:00Z', withdrawn_at: new Date().toISOString() }]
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
});