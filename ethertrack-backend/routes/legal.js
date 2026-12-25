/**
 * routes/legal.js — EtherTrack
 * Legal document serving, version management, acceptance recording, and consent management
 */

'use strict';

const router = require('express').Router();
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { body, validationResult, query } = require('express-validator');

const { safeQuery, withTransaction } = require('../db/pool');
const { authenticate, requireRole } = require('../middleware/auth');
const { generateIdempotencyKey } = require('../lib/idempotency');
const { sendLegalUpdateEmail } = require('../services/email');

// ─── CONSTANTS ────────────────────────────────────────────────────────────────

const DOCUMENT_IDS = ['terms_of_service', 'privacy_policy', 'disclaimer'];
const ACCEPTANCE_REQUIRED_DOCS = ['terms_of_service', 'disclaimer'];
const ACKNOWLEDGEMENT_DOCS = ['privacy_policy'];

const LEGAL_DOCS_ROOT = path.join(__dirname, '..', '..'); // Project root where .MD files live

const ROOT_MARKDOWN_FILES = {
    terms_of_service: 'LEGAL_TERMS_OF_SERVICE.md',
    privacy_policy: 'LEGAL_PRIVACY_POLICY.md',
    disclaimer: 'LEGAL_DISCLAIMER.md'
};

const ROOT_MARKDOWN_FILES_ALT = {
    terms_of_service: 'LEGAL_TERMS_OF_SERVICE.MD',
    privacy_policy: 'LEGAL_PRIVACY_POLICY.MD',
    disclaimer: 'LEGAL_DISCLAIMER.MD'
};

// ─── HELPERS ──────────────────────────────────────────────────────────────────

function sha256(content) {
    return crypto.createHash('sha256').update(content, 'utf8').digest('hex');
}

function validateDocumentId(docId) {
    return DOCUMENT_IDS.includes(docId);
}

function getMarkdownFilePath(documentId) {
    const primary = ROOT_MARKDOWN_FILES[documentId];
    const alt = ROOT_MARKDOWN_FILES_ALT[documentId];
    
    const primaryPath = path.join(LEGAL_DOCS_ROOT, primary);
    const altPath = path.join(LEGAL_DOCS_ROOT, alt);
    
    if (fs.existsSync(primaryPath)) return primaryPath;
    if (fs.existsSync(altPath)) return altPath;
    return null;
}

function readMarkdownFile(documentId) {
    const filePath = getMarkdownFilePath(documentId);
    if (!filePath) return null;
    
    try {
        return fs.readFileSync(filePath, 'utf8');
    } catch (e) {
        console.error(`[legal] Failed to read ${documentId}:`, e.message);
        return null;
    }
}

function extractVersionFromContent(content) {
    // Try to extract version from "Last updated:" or "Effective Date:" lines
    const patterns = [
        /(?:Last updated|Effective Date):\s*([^\n]+)/i,
        /Version:\s*([^\n]+)/i,
        /v(\d+\.\d+\.\d+)/i
    ];
    
    for (const pattern of patterns) {
        const match = content.match(pattern);
        if (match && match[1]) {
            return match[1].trim().replace(/[<>]/g, '');
        }
    }
    // Fallback: use date
    return new Date().toISOString().split('T')[0];
}

// ─── PUBLIC ROUTES: Serve Legal Documents ────────────────────────────────────

/**
 * GET /api/legal/documents/:documentId
 * Returns the current published version of a legal document
 * Public route - no authentication required
 */
router.get('/documents/:documentId', async (req, res) => {
    try {
        const { documentId } = req.params;
        
        if (!validateDocumentId(documentId)) {
            return res.status(400).json({ error: 'Invalid document identifier' });
        }
        
        // Serve directly from root Markdown files (source of truth)
        // Database is used for versioning/history; markdown is authoritative
        const markdownContent = readMarkdownFile(documentId);
        if (markdownContent) {
            return res.json({
                document_id: documentId,
                version: extractVersionFromContent(markdownContent),
                content: markdownContent,
                content_hash: sha256(markdownContent),
                effective_at: new Date().toISOString(),
                published_at: new Date().toISOString(),
                source: 'root_markdown'
            });
        }
        
        // If no markdown file, try database as last resort
        try {
            const result = await safeQuery(
                `SELECT id, document_id, version, content, content_hash, effective_at, published_at, change_summary
                 FROM legal_document_versions
                 WHERE document_id = $1 AND publication_status = 'published'
                 ORDER BY effective_at DESC NULLS LAST, published_at DESC NULLS LAST, created_at DESC
                 LIMIT 1`,
                [documentId]
            );
            
            if (result.rows.length) {
                return res.json({
                    ...result.rows[0],
                    source: 'database'
                });
            }
        } catch (e) {
            console.warn('[legal] DB query failed:', e.message);
        }
        
        return res.status(404).json({ error: 'Document not found or not published' });
    } catch (e) {
        console.error('[legal] GET /documents/:documentId error:', e.message);
        res.status(500).json({ error: 'Failed to fetch document' });
    }
});

/**
 * GET /api/legal/documents/:documentId/versions
 * Returns all published versions of a document (for audit/history)
 */
router.get('/documents/:documentId/versions', authenticate, async (req, res) => {
    try {
        const { documentId } = req.params;
        
        if (!validateDocumentId(documentId)) {
            return res.status(400).json({ error: 'Invalid document identifier' });
        }
        
        const { rows } = await safeQuery(
            `SELECT id, version, content_hash, effective_at, published_at, publication_status,
                    change_classification, requires_reacceptance, change_summary, created_at
             FROM legal_document_versions
             WHERE document_id = $1
             ORDER BY created_at DESC`,
            [documentId]
        );
        
        res.json({ versions: rows });
    } catch (e) {
        console.error('[legal] GET /documents/:documentId/versions error:', e.message);
        res.status(500).json({ error: 'Failed to fetch versions' });
    }
});

/**
 * GET /api/legal/user-status
 * Returns the authenticated user's legal acceptance status for all documents
 */
router.get('/user-status', authenticate, async (req, res) => {
    try {
        const userId = req.user.id;
        
        // Get current published versions
        const { rows: publishedVersions } = await safeQuery(
            `SELECT document_id, id as version_id, version, content_hash, effective_at, requires_reacceptance
             FROM legal_document_versions
             WHERE publication_status = 'published'
             AND document_id = ANY($1)`,
            [DOCUMENT_IDS]
        );
        
        // Get user's acceptance records
        const { rows: acceptances } = await safeQuery(
            `SELECT ula.document_id, ula.document_version_id, ula.event_type, ula.accepted_at,
                    ula.content_hash, ula.source_context, ula.is_current,
                    ldv.version as accepted_version, ldv.content_hash as accepted_hash
             FROM user_legal_acceptances ula
             JOIN legal_document_versions ldv ON ula.document_version_id = ldv.id
             WHERE ula.user_id = $1 AND ula.is_current = TRUE`,
            [userId]
        );
        
        // Get user's consent records
        const { rows: consents } = await safeQuery(
            `SELECT purpose, status, decided_at, withdrawn_at, consent_policy_version
             FROM user_consents
             WHERE user_id = $1`,
            [userId]
        );
        
        // Build status for each document
        const status = {};
        for (const docId of DOCUMENT_IDS) {
            const published = publishedVersions.find(v => v.document_id === docId);
            const acceptance = acceptances.find(a => a.document_id === docId);
            const requiresReacceptance = published?.requires_reacceptance && acceptance && 
                acceptance.document_version_id !== published.version_id;
            
            status[docId] = {
                document_id: docId,
                current_version: published ? {
                    version_id: published.version_id,
                    version: published.version,
                    content_hash: published.content_hash,
                    effective_at: published.effective_at,
                    requires_reacceptance: published.requires_reacceptance
                } : null,
                user_acceptance: acceptance ? {
                    version_id: acceptance.document_version_id,
                    version: acceptance.accepted_version,
                    content_hash: acceptance.accepted_hash,
                    event_type: acceptance.event_type,
                    accepted_at: acceptance.accepted_at,
                    source_context: acceptance.source_context,
                    is_current: acceptance.is_current,
                    matches_current: acceptance.document_version_id === published?.version_id
                } : null,
                status: acceptance 
                    ? (requiresReacceptance ? 'review_required' : 'current')
                    : (published ? 'not_accepted' : 'no_published_version'),
                requires_action: !acceptance || requiresReacceptance
            };
        }
        
        // Add consent status
        const consentStatus = {};
        for (const consent of consents) {
            consentStatus[consent.purpose] = {
                purpose: consent.purpose,
                status: consent.status,
                decided_at: consent.decided_at,
                withdrawn_at: consent.withdrawn_at,
                policy_version: consent.consent_policy_version
            };
        }
        
        res.json({
            documents: status,
            consents: consentStatus,
            overall_compliance: req.user.legal_compliance_status || 'pending'
        });
    } catch (e) {
        console.error('[legal] GET /user-status error:', e.message);
        res.status(500).json({ error: 'Failed to fetch legal status' });
    }
});

// ─── ACCEPTANCE RECORDING ─────────────────────────────────────────────────────

/**
 * POST /api/legal/accept
 * Record user's acceptance/acknowledgement of a legal document
 * Requires authentication
 */
router.post('/accept', authenticate, [
    body('document_id').isIn(DOCUMENT_IDS).withMessage('Invalid document'),
    body('event_type').isIn(['accepted', 'acknowledged']).withMessage('Invalid event type'),
    body('version_id').optional().isUUID().withMessage('Invalid version ID')
], async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
    
    const { document_id, event_type, version_id } = req.body;
    const userId = req.user.id;
    
    try {
        // Find version to use - either provided or current published
        let version;
        if (version_id) {
            const { rows: versionRows } = await safeQuery(
                `SELECT id, document_id, version, content_hash, requires_reacceptance
                 FROM legal_document_versions
                 WHERE id = $1 AND publication_status = 'published'`,
                [version_id]
            );
            if (!versionRows.length) {
                return res.status(404).json({ error: 'Document version not found or not published' });
            }
            version = versionRows[0];
            if (version.document_id !== document_id) {
                return res.status(400).json({ error: 'Version does not match document' });
            }
        } else {
            // Auto-find current published version
            const { rows: versionRows } = await safeQuery(
                `SELECT id, document_id, version, content_hash, requires_reacceptance
                 FROM legal_document_versions
                 WHERE document_id = $1 AND publication_status = 'published'
                 ORDER BY effective_at DESC NULLS LAST, published_at DESC NULLS LAST, created_at DESC
                 LIMIT 1`,
                [document_id]
            );
            if (!versionRows.length) {
                return res.status(404).json({ error: 'No published version found for this document' });
            }
            version = versionRows[0];
        }
        
        // Validate event type matches document requirements
        if (ACCEPTANCE_REQUIRED_DOCS.includes(document_id) && event_type !== 'accepted') {
            return res.status(400).json({ error: 'This document requires explicit acceptance' });
        }
        if (ACKNOWLEDGEMENT_DOCS.includes(document_id) && event_type !== 'acknowledged') {
            return res.status(400).json({ error: 'This document requires acknowledgement' });
        }
        
        // Check if user already accepted this version
        const { rows: existing } = await safeQuery(
            `SELECT id FROM user_legal_acceptances
             WHERE user_id = $1 AND document_version_id = $2`,
            [userId, version.id]
        );
        
        if (existing.length) {
            return res.json({ 
                message: 'Already accepted this version',
                already_recorded: true
            });
        }
        
        // Record acceptance
        const { rows } = await safeQuery(
            `INSERT INTO user_legal_acceptances
               (user_id, document_id, document_version_id, content_hash, event_type, source_context, ip_address, user_agent)
             VALUES ($1, $2, $3, $4, $5, 'profile', $6, $7)
             RETURNING id, accepted_at`,
            [userId, document_id, version.id, version.content_hash, event_type, req.ip, req.get('user-agent')]
        );
        
        // Update user's legal compliance status
        await updateUserLegalComplianceStatus(userId);
        
        res.status(201).json({
            message: `${event_type === 'accepted' ? 'Accepted' : 'Acknowledged'} successfully`,
            acceptance: {
                id: rows[0].id,
                document_id,
                version_id: version.id,
                version: version.version,
                event_type,
                accepted_at: rows[0].accepted_at
            }
        });
    } catch (e) {
        console.error('[legal] POST /accept error:', e.message);
        res.status(500).json({ error: 'Failed to record acceptance' });
    }
});

/**
 * POST /api/legal/signup-acceptances
 * Record all three legal acceptances during signup (server-side enforcement)
 * This is called from the signup flow after email verification
 */
router.post('/signup-acceptances', authenticate, [
    body('acceptances').isArray({ min: 3, max: 3 }).withMessage('Must provide all three acceptances'),
    body('acceptances.*.document_id').isIn(DOCUMENT_IDS).withMessage('Invalid document'),
    body('acceptances.*.event_type').isIn(['accepted', 'acknowledged']).withMessage('Invalid event type'),
    body('acceptances.*.version_id').optional().isUUID().withMessage('Invalid version ID')
], async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
    
    const { acceptances } = req.body;
    const userId = req.user.id;
    
    // Validate all three documents are present with correct event types
    const docEvents = {};
    for (const a of acceptances) {
        docEvents[a.document_id] = a.event_type;
    }
    
    for (const docId of ACCEPTANCE_REQUIRED_DOCS) {
        if (docEvents[docId] !== 'accepted') {
            return res.status(400).json({ 
                error: `${docId} requires explicit acceptance` 
            });
        }
    }
    if (docEvents.privacy_policy !== 'acknowledged') {
        return res.status(400).json({ 
            error: 'Privacy Policy requires acknowledgement' 
        });
    }
    
    try {
        await withTransaction(async (client) => {
            for (const acceptance of acceptances) {
                const { document_id, event_type, version_id } = acceptance;
                
                // Find version to use - either provided or current published
                let version;
                if (version_id) {
                    const { rows: versionRows } = await client.query(
                        `SELECT id, document_id, version, content_hash
                         FROM legal_document_versions
                         WHERE id = $1 AND publication_status = 'published'`,
                        [version_id]
                    );
                    if (!versionRows.length) {
                        throw new Error(`Version not found for ${document_id}`);
                    }
                    version = versionRows[0];
                    if (version.document_id !== document_id) {
                        throw new Error(`Version mismatch for ${document_id}`);
                    }
                } else {
                    // Auto-find current published version
                    const { rows: versionRows } = await client.query(
                        `SELECT id, document_id, version, content_hash
                         FROM legal_document_versions
                         WHERE document_id = $1 AND publication_status = 'published'
                         ORDER BY effective_at DESC NULLS LAST, published_at DESC NULLS LAST, created_at DESC
                         LIMIT 1`,
                        [document_id]
                    );
                    if (!versionRows.length) {
                        throw new Error(`No published version found for ${document_id}`);
                    }
                    version = versionRows[0];
                }
                
                // Record acceptance
                await client.query(
                    `INSERT INTO user_legal_acceptances
                       (user_id, document_id, document_version_id, content_hash, event_type, source_context, ip_address, user_agent)
                     VALUES ($1, $2, $3, $4, $5, 'signup', $6, $7)
                     ON CONFLICT (user_id, document_version_id) DO NOTHING`,
                    [userId, document_id, version.id, version.content_hash, event_type, req.ip, req.get('user-agent')]
                );
            }
        });
        
        // Update user's legal compliance status
        await updateUserLegalComplianceStatus(userId);
        
        res.status(201).json({ message: 'All legal acceptances recorded successfully' });
    } catch (e) {
        console.error('[legal] POST /signup-acceptances error:', e.message);
        res.status(500).json({ error: 'Failed to record signup acceptances' });
    }
});

// ─── CONSENT MANAGEMENT ───────────────────────────────────────────────────────

/**
 * GET /api/legal/consents
 * Get user's consent preferences
 */
router.get('/consents', authenticate, async (req, res) => {
    try {
        const { rows } = await safeQuery(
            `SELECT purpose, status, decided_at, withdrawn_at, consent_policy_version
             FROM user_consents
             WHERE user_id = $1`,
            [req.user.id]
        );
        
        // Ensure all consent purposes have a record (default to pending)
        const result = {};
        for (const purpose of Object.values(require('../lib/consentPurposes').CONSENT_PURPOSES)) {
            const existing = rows.find(r => r.purpose === purpose);
            result[purpose] = existing || { purpose, status: 'pending' };
        }
        
        res.json({ consents: result });
    } catch (e) {
        console.error('[legal] GET /consents error:', e.message);
        res.status(500).json({ error: 'Failed to fetch consents' });
    }
});

/**
 * POST /api/legal/consents
 * Grant or withdraw consent for a specific purpose
 */
router.post('/consents', authenticate, [
    body('purpose').isIn(['analytics']).withMessage('Invalid consent purpose'),
    body('status').isIn(['granted', 'withdrawn']).withMessage('Invalid status')
], async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
    
    const { purpose, status } = req.body;
    const userId = req.user.id;
    
    try {
        const { rows } = await safeQuery(
            `INSERT INTO user_consents (user_id, purpose, status, consent_policy_version, source_context, ip_address, user_agent)
             VALUES ($1, $2, $3, '1.0', 'profile', $4, $5)
             ON CONFLICT (user_id, purpose) DO UPDATE SET
               status = EXCLUDED.status,
               decided_at = CASE WHEN EXCLUDED.status = 'granted' THEN NOW() ELSE user_consents.decided_at END,
               withdrawn_at = CASE WHEN EXCLUDED.status = 'withdrawn' THEN NOW() ELSE NULL END,
               source_context = EXCLUDED.source_context,
               ip_address = EXCLUDED.ip_address,
               user_agent = EXCLUDED.user_agent
             RETURNING purpose, status, decided_at, withdrawn_at`,
            [userId, purpose, status, req.ip, req.get('user-agent')]
        );
        
        res.json({
            message: `Consent ${status} successfully`,
            consent: rows[0]
        });
    } catch (e) {
        console.error('[legal] POST /consents error:', e.message);
        res.status(500).json({ error: 'Failed to update consent' });
    }
});

/**
 * DELETE /api/legal/consents/:purpose
 * Withdraw consent (alias for POST with status=withdrawn)
 */
router.delete('/consents/:purpose', authenticate, async (req, res) => {
    const { purpose } = req.params;
    
    if (!['analytics'].includes(purpose)) {
        return res.status(400).json({ error: 'Invalid consent purpose' });
    }
    
    try {
        const { rows } = await safeQuery(
            `UPDATE user_consents
             SET status = 'withdrawn', withdrawn_at = NOW(), source_context = 'profile', ip_address = $2, user_agent = $3
             WHERE user_id = $1 AND purpose = $4
             RETURNING purpose, status, decided_at, withdrawn_at`,
            [req.user.id, req.ip, req.get('user-agent'), purpose]
        );
        
        if (!rows.length) {
            return res.status(404).json({ error: 'Consent record not found' });
        }
        
        res.json({
            message: 'Consent withdrawn successfully',
            consent: rows[0]
        });
    } catch (e) {
        console.error('[legal] DELETE /consents/:purpose error:', e.message);
        res.status(500).json({ error: 'Failed to withdraw consent' });
    }
});

// ─── ADMIN ROUTES: Document Version Management ────────────────────────────────

/**
 * POST /api/legal/admin/publish
 * Publish a new version of a legal document (admin only)
 */
router.post('/admin/publish', authenticate, requireRole('admin'), [
    body('document_id').isIn(DOCUMENT_IDS).withMessage('Invalid document'),
    body('version').isString().notEmpty().withMessage('Version is required'),
    body('content').isString().notEmpty().withMessage('Content is required'),
    body('change_classification').isIn(['editorial', 'material', 'requires_legal_review']).withMessage('Invalid classification'),
    body('requires_reacceptance').optional().isBoolean(),
    body('change_summary').optional().isString(),
    body('effective_at').optional().isISO8601()
], async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
    
    const { document_id, version, content, change_classification, requires_reacceptance, change_summary, effective_at } = req.body;
    const adminId = req.user.id;
    
    const contentHash = sha256(content);
    
    try {
        // Check if this exact content hash already exists
        const { rows: existing } = await safeQuery(
            `SELECT id FROM legal_document_versions WHERE content_hash = $1`,
            [contentHash]
        );
        
        if (existing.length) {
            return res.status(409).json({ 
                error: 'Identical content already exists as a version',
                existing_version_id: existing[0].id
            });
        }
        
        // Check version uniqueness
        const { rows: versionExists } = await safeQuery(
            `SELECT id FROM legal_document_versions WHERE document_id = $1 AND version = $2`,
            [document_id, version]
        );
        
        if (versionExists.length) {
            return res.status(409).json({ error: 'Version identifier already exists for this document' });
        }
        
        // Retire current published version
        await safeQuery(
            `UPDATE legal_document_versions
             SET publication_status = 'retired', retired_at = NOW()
             WHERE document_id = $1 AND publication_status = 'published'`,
            [document_id]
        );
        
        // Insert new version
        const effectiveAt = effective_at ? new Date(effective_at) : new Date();
        const { rows } = await safeQuery(
            `INSERT INTO legal_document_versions
               (document_id, version, content_hash, content, publication_status, effective_at, published_at,
                change_classification, requires_reacceptance, change_summary, reviewed_by, reviewed_at, source_revision)
             VALUES ($1, $2, $3, $4, 'published', $5, NOW(), $6, $7, $8, $9, NOW(), $10)
             RETURNING id, document_id, version, content_hash, publication_status, effective_at, published_at`,
            [document_id, version, contentHash, content, effectiveAt, change_classification, 
             requires_reacceptance ?? (change_classification === 'material'), change_summary, adminId, process.env.GITHUB_SHA || 'manual']
        );
        
        // If reacceptance required, trigger notifications
        if (rows[0].requires_reacceptance) {
            await triggerReacceptanceNotifications(rows[0].id, document_id);
        }
        
        res.status(201).json({
            message: 'Document version published successfully',
            version: rows[0]
        });
    } catch (e) {
        console.error('[legal] POST /admin/publish error:', e.message);
        res.status(500).json({ error: 'Failed to publish document version' });
    }
});

/**
 * POST /api/legal/admin/sync-from-root
 * Sync legal documents from root Markdown files (admin only)
 * Used during deployment to publish updated documents
 */
router.post('/admin/sync-from-root', authenticate, requireRole('admin'), async (req, res) => {
    try {
        const results = [];
        
        for (const documentId of DOCUMENT_IDS) {
            const markdownContent = readMarkdownFile(documentId);
            if (!markdownContent) {
                results.push({ document_id: documentId, status: 'error', error: 'Root Markdown file not found' });
                continue;
            }
            
            const contentHash = sha256(markdownContent);
            const version = extractVersionFromContent(markdownContent);
            
            // Check if this version already exists
            const { rows: existing } = await safeQuery(
                `SELECT id FROM legal_document_versions WHERE document_id = $1 AND content_hash = $2`,
                [documentId, contentHash]
            );
            
            if (existing.length) {
                results.push({ 
                    document_id: documentId, 
                    status: 'unchanged', 
                    version_id: existing[0].id,
                    version 
                });
                continue;
            }
            
            // Determine if this is a material change by comparing with current published
            const { rows: current } = await safeQuery(
                `SELECT id, content_hash, change_classification FROM legal_document_versions
                 WHERE document_id = $1 AND publication_status = 'published'
                 ORDER BY published_at DESC LIMIT 1`,
                [documentId]
            );
            
            let changeClassification = 'editorial';
            let requiresReacceptance = false;
            
            if (current.length) {
                // Content changed - classify based on admin review or default to material
                // For auto-sync, we default to 'requires_legal_review' for safety
                changeClassification = 'requires_legal_review';
                requiresReacceptance = false; // Requires manual review
            }
            
            // Retire current
            await safeQuery(
                `UPDATE legal_document_versions SET publication_status = 'retired', retired_at = NOW()
                 WHERE document_id = $1 AND publication_status = 'published'`,
                [documentId]
            );
            
            // Insert new version as draft (requires admin review before publishing)
            const { rows } = await safeQuery(
                `INSERT INTO legal_document_versions
                   (document_id, version, content_hash, content, publication_status, effective_at,
                    change_classification, requires_reacceptance, change_summary, reviewed_by, source_revision)
                 VALUES ($1, $2, $3, $4, 'draft', NOW(), $5, $6, $7, $8, $9)
                 RETURNING id, version, publication_status`,
                [documentId, version, contentHash, markdownContent, changeClassification, requiresReacceptance,
                 `Auto-synced from root Markdown file`, req.user.id, process.env.GITHUB_SHA || 'manual']
            );
            
            results.push({ 
                document_id: documentId, 
                status: 'created_as_draft', 
                version_id: rows[0].id,
                version,
                requires_review: changeClassification === 'requires_legal_review'
            });
        }
        
        res.json({ message: 'Sync from root completed', results });
    } catch (e) {
        console.error('[legal] POST /admin/sync-from-root error:', e.message);
        res.status(500).json({ error: 'Failed to sync from root' });
    }
});

/**
 * POST /api/legal/admin/approve-version
 * Approve a draft version for publication (admin only)
 */
router.post('/admin/approve-version', authenticate, requireRole('admin'), [
    body('version_id').isUUID().withMessage('Invalid version ID'),
    body('change_classification').isIn(['editorial', 'material', 'requires_legal_review']).withMessage('Invalid classification'),
    body('requires_reacceptance').optional().isBoolean(),
    body('change_summary').optional().isString()
], async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
    
    const { version_id, change_classification, requires_reacceptance, change_summary } = req.body;
    const adminId = req.user.id;
    
    try {
        const { rows: versionRows } = await safeQuery(
            `SELECT * FROM legal_document_versions WHERE id = $1 AND publication_status = 'draft'`,
            [version_id]
        );
        
        if (!versionRows.length) {
            return res.status(404).json({ error: 'Draft version not found' });
        }
        
        const version = versionRows[0];
        
        // Retire current published
        await safeQuery(
            `UPDATE legal_document_versions SET publication_status = 'retired', retired_at = NOW()
             WHERE document_id = $1 AND publication_status = 'published'`,
            [version.document_id]
        );
        
        // Publish this version
        const { rows } = await safeQuery(
            `UPDATE legal_document_versions
             SET publication_status = 'published', published_at = NOW(),
                 change_classification = $2, requires_reacceptance = $3, change_summary = $4,
                 reviewed_by = $5, reviewed_at = NOW()
             WHERE id = $1
             RETURNING *`,
            [version_id, change_classification, requires_reacceptance ?? (change_classification === 'material'), change_summary, adminId]
        );
        
        // Trigger notifications if reacceptance required
        if (rows[0].requires_reacceptance) {
            await triggerReacceptanceNotifications(rows[0].id, rows[0].document_id);
        }
        
        res.json({ message: 'Version approved and published', version: rows[0] });
    } catch (e) {
        console.error('[legal] POST /admin/approve-version error:', e.message);
        res.status(500).json({ error: 'Failed to approve version' });
    }
});

/**
 * GET /api/legal/admin/pending-notifications
 * Get status of legal document notifications (admin only)
 */
router.get('/admin/pending-notifications', authenticate, requireRole('admin'), async (req, res) => {
    try {
        const { rows } = await safeQuery(
            `SELECT ldn.*, ldv.document_id, ldv.version, u.email as recipient_email
             FROM legal_document_notifications ldn
             JOIN legal_document_versions ldv ON ldn.document_version_id = ldv.id
             JOIN users u ON ldn.recipient_user_id = u.id
             ORDER BY ldn.created_at DESC
             LIMIT 100`,
            []
        );
        
        res.json({ notifications: rows });
    } catch (e) {
        console.error('[legal] GET /admin/pending-notifications error:', e.message);
        res.status(500).json({ error: 'Failed to fetch notifications' });
    }
});

// ─── LEGACY USER MIGRATION ────────────────────────────────────────────────────

/**
 * POST /api/legal/admin/migrate-legacy-users
 * Migrate existing users to the new legal acceptance system (admin only)
 */
router.post('/admin/migrate-legacy-users', authenticate, requireRole('admin'), async (req, res) => {
    try {
        // Get all users who don't have acceptance records
        const { rows: usersWithoutRecords } = await safeQuery(
            `SELECT u.id, u.email, u.created_at, u.full_name
             FROM users u
             LEFT JOIN user_legal_acceptances ula ON u.id = ula.user_id
             WHERE ula.id IS NULL
             AND u.is_active = TRUE`
        );
        
        let migrated = 0;
        let errors = 0;
        
        for (const user of usersWithoutRecords) {
            try {
                // Check if user has any evidence of prior acceptance
                // For now, mark as legacy_unknown - they'll need to review on next login
                const currentVersions = await safeQuery(
                    `SELECT id, document_id FROM legal_document_versions WHERE publication_status = 'published'`
                );
                
                for (const version of currentVersions.rows) {
                    await safeQuery(
                        `INSERT INTO user_legal_acceptances
                           (user_id, document_id, document_version_id, content_hash, event_type, source_context, is_current)
                         VALUES ($1, $2, $3, $4, 'legacy_unknown', 'migration', TRUE)
                         ON CONFLICT (user_id, document_version_id) DO NOTHING`,
                        [user.id, version.document_id, version.id, version.content_hash]
                    );
                }
                
                await safeQuery(
                    `UPDATE users SET legal_compliance_status = 'legacy_unknown' WHERE id = $1`,
                    [user.id]
                );
                
                migrated++;
            } catch (e) {
                console.error(`[legal] Migration failed for user ${user.id}:`, e.message);
                errors++;
            }
        }
        
        res.json({ message: 'Migration completed', migrated, errors });
    } catch (e) {
        console.error('[legal] POST /admin/migrate-legacy-users error:', e.message);
        res.status(500).json({ error: 'Migration failed' });
    }
});

// ─── HELPER FUNCTIONS ─────────────────────────────────────────────────────────

async function updateUserLegalComplianceStatus(userId) {
    // Check if user has accepted all required documents
    const { rows: requiredDocs } = await safeQuery(
        `SELECT document_id FROM legal_document_versions WHERE publication_status = 'published' AND document_id = ANY($1)`,
        [ACCEPTANCE_REQUIRED_DOCS]
    );
    
    const { rows: acknowledgedDocs } = await safeQuery(
        `SELECT document_id FROM legal_document_versions WHERE publication_status = 'published' AND document_id = ANY($1)`,
        [ACKNOWLEDGEMENT_DOCS]
    );
    
    const { rows: userAcceptances } = await safeQuery(
        `SELECT document_id FROM user_legal_acceptances
         WHERE user_id = $1 AND is_current = TRUE AND event_type IN ('accepted', 'acknowledged')`,
        [userId]
    );
    
    const acceptedRequired = requiredDocs.every(d => userAcceptances.some(a => a.document_id === d.document_id));
    const acknowledgedPrivacy = acknowledgedDocs.every(d => userAcceptances.some(a => a.document_id === d.document_id));
    
    let status = 'pending';
    if (acceptedRequired && acknowledgedPrivacy) {
        status = 'compliant';
    } else if (userAcceptances.length > 0) {
        status = 'partial';
    } else {
        status = 'legacy_unknown';
    }
    
    await safeQuery(
        `UPDATE users SET legal_compliance_status = $1, last_legal_review_at = NOW() WHERE id = $2`,
        [status, userId]
    );
}

async function triggerReacceptanceNotifications(versionId, documentId) {
    try {
        // Find users who accepted the previous version
        const { rows: previousVersion } = await safeQuery(
            `SELECT id FROM legal_document_versions
             WHERE document_id = $1 AND publication_status = 'retired'
             ORDER BY retired_at DESC LIMIT 1`,
            [documentId]
        );
        
        if (!previousVersion.length) return;
        
        const { rows: affectedUsers } = await safeQuery(
            `SELECT user_id FROM user_legal_acceptances
             WHERE document_version_id = $1 AND is_current = TRUE`,
            [previousVersion[0].id]
        );
        
        // Create notification records (actual sending is async via email worker)
        for (const user of affectedUsers) {
            const idempotencyKey = generateIdempotencyKey(`legal-notif-${versionId}-${user.user_id}`);
            
            await safeQuery(
                `INSERT INTO legal_document_notifications
                   (document_version_id, notification_type, recipient_user_id, idempotency_key)
                 VALUES ($1, 'reacceptance_required', $2, $3)
                 ON CONFLICT (idempotency_key) DO NOTHING`,
                [versionId, user.user_id, idempotencyKey]
            );
        }
    } catch (e) {
        console.error('[legal] triggerReacceptanceNotifications error:', e.message);
    }
}

// ─── INITIALIZATION HELPER ────────────────────────────────────────────────────

/**
 * POST /api/legal/admin/initialize
 * Initialize legal documents from root Markdown files (run once on deployment)
 */
router.post('/admin/initialize', authenticate, requireRole('admin'), async (req, res) => {
    try {
        const results = [];
        
        for (const documentId of DOCUMENT_IDS) {
            const markdownContent = readMarkdownFile(documentId);
            if (!markdownContent) {
                results.push({ document_id: documentId, status: 'error', error: 'Root Markdown file not found' });
                continue;
            }
            
            const contentHash = sha256(markdownContent);
            const version = extractVersionFromContent(markdownContent);
            
            // Check if already exists
            const { rows: existing } = await safeQuery(
                `SELECT id FROM legal_document_versions WHERE document_id = $1 AND content_hash = $2`,
                [documentId, contentHash]
            );
            
            if (existing.length) {
                // Ensure it's published
                await safeQuery(
                    `UPDATE legal_document_versions SET publication_status = 'published', published_at = NOW()
                     WHERE id = $1 AND publication_status != 'published'`,
                    [existing[0].id]
                );
                results.push({ document_id: documentId, status: 'already_exists', version_id: existing[0].id });
                continue;
            }
            
            // Create initial published version
            const { rows } = await safeQuery(
                `INSERT INTO legal_document_versions
                   (document_id, version, content_hash, content, publication_status, effective_at, published_at,
                    change_classification, requires_reacceptance, change_summary, source_revision)
                 VALUES ($1, $2, $3, $4, 'published', NOW(), NOW(), 'editorial', FALSE, 'Initial publication from root Markdown', $5)
                 RETURNING id`,
                [documentId, version, contentHash, markdownContent, process.env.GITHUB_SHA || 'manual']
            );
            
            results.push({ document_id: documentId, status: 'created', version_id: rows[0].id, version });
        }
        
        res.json({ message: 'Legal documents initialized', results });
    } catch (e) {
        console.error('[legal] POST /admin/initialize error:', e.message);
        res.status(500).json({ error: 'Initialization failed' });
    }
});

// ─── REVOKE REQUEST HANDLING ───────────────────────────────────────────────────

/**
 * POST /api/legal/revoke-request
 * Submit a revocation request for a legal document acceptance
 * Requires authentication
 */
router.post('/revoke-request', authenticate, [
    body('document_id').isIn(DOCUMENT_IDS).withMessage('Invalid document'),
    body('reason').isString().isLength({ min: 10, max: 1000 }).withMessage('Reason must be between 10 and 1000 characters')
], async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });
    
    const { document_id, reason } = req.body;
    const userId = req.user.id;
    
    try {
        // Check if user has accepted this document
        const { rows: acceptance } = await safeQuery(
            `SELECT ula.id, ula.document_id, ula.document_version_id, ula.event_type, ula.accepted_at,
                    ldv.version, ldv.content_hash
             FROM user_legal_acceptances ula
             JOIN legal_document_versions ldv ON ula.document_version_id = ldv.id
             WHERE ula.user_id = $1 AND ula.document_id = $2 AND ula.is_current = TRUE`,
            [userId, document_id]
        );
        
        if (!acceptance.length) {
            return res.status(404).json({ error: 'No active acceptance found for this document' });
        }
        
        const userAcceptance = acceptance[0];
        
        // Check if there's already a pending revoke request
        const { rows: existingRequest } = await safeQuery(
            `SELECT id FROM legal_revoke_requests
             WHERE user_id = $1 AND document_id = $2 AND status = 'pending'`,
            [userId, document_id]
        );
        
        if (existingRequest.length) {
            return res.status(409).json({ error: 'A revocation request for this document is already pending' });
        }
        
        // Create revoke request
        const { rows } = await safeQuery(
            `INSERT INTO legal_revoke_requests
               (user_id, document_id, document_version_id, reason, status, requested_at)
             VALUES ($1, $2, $3, $4, 'pending', NOW())
             RETURNING id, document_id, status, requested_at`,
            [userId, document_id, userAcceptance.document_version_id, reason]
        );
        
        res.status(201).json({
            message: 'Revocation request submitted for admin review',
            request: rows[0]
        });
    } catch (e) {
        console.error('[legal] POST /revoke-request error:', e.message);
        res.status(500).json({ error: 'Failed to submit revocation request' });
    }
});

/**
 * GET /api/legal/admin/revoke-requests
 * Get all revoke requests (admin only)
 */
router.get('/admin/revoke-requests', authenticate, requireRole('admin'), async (req, res) => {
    try {
        const { rows } = await safeQuery(
            `SELECT lrr.*, u.email as user_email, u.full_name as user_name,
                    ldv.document_id, ldv.version as document_version,
                    lrr.status, lrr.reason, lrr.requested_at, lrr.reviewed_at,
                    reviewer.email as reviewed_by_email
             FROM legal_revoke_requests lrr
             JOIN users u ON lrr.user_id = u.id
             JOIN legal_document_versions ldv ON lrr.document_version_id = ldv.id
             LEFT JOIN users reviewer ON lrr.reviewed_by = reviewer.id
             ORDER BY lrr.requested_at DESC
             LIMIT 100`,
            []
        );
        
        res.json({ requests: rows });
    } catch (e) {
        console.error('[legal] GET /admin/revoke-requests error:', e.message);
        res.status(500).json({ error: 'Failed to fetch revoke requests' });
    }
});

/**
 * POST /api/legal/admin/revoke-requests/:id/approve
 * Approve a revoke request (admin only)
 */
router.post('/admin/revoke-requests/:id/approve', authenticate, requireRole('admin'), async (req, res) => {
    try {
        const requestId = req.params.id;
        const adminId = req.user.id;
        
        // Get the request
        const { rows: request } = await safeQuery(
            `SELECT * FROM legal_revoke_requests WHERE id = $1`,
            [requestId]
        );
        
        if (!request.length) {
            return res.status(404).json({ error: 'Revoke request not found' });
        }
        
        const revokeRequest = request[0];
        
        if (revokeRequest.status !== 'pending') {
            return res.status(400).json({ error: 'Request is not pending' });
        }
        
        // Use transaction to ensure atomicity
        await withTransaction(async (client) => {
            // Update revoke request status
            await client.query(
                `UPDATE legal_revoke_requests
                 SET status = 'approved', reviewed_by = $1, reviewed_at = NOW()
                 WHERE id = $2`,
                [adminId, requestId]
            );
            
            // Remove the user's acceptance (set is_current = false)
            await client.query(
                `UPDATE user_legal_acceptances
                 SET is_current = FALSE
                 WHERE user_id = $1 AND document_id = $2 AND is_current = TRUE`,
                [revokeRequest.user_id, revokeRequest.document_id]
            );
            
            // Update user's legal compliance status
            await client.query(
                `SELECT update_user_legal_compliance_status($1)`,
                [revokeRequest.user_id]
            );
        });
        
        res.json({ message: 'Revocation request approved and acceptance revoked' });
    } catch (e) {
        console.error('[legal] POST /admin/revoke-requests/:id/approve error:', e.message);
        res.status(500).json({ error: 'Failed to approve revoke request' });
    }
});

/**
 * POST /api/legal/admin/revoke-requests/:id/reject
 * Reject a revoke request (admin only)
 */
router.post('/admin/revoke-requests/:id/reject', authenticate, requireRole('admin'), async (req, res) => {
    try {
        const requestId = req.params.id;
        const adminId = req.user.id;
        
        const { rows: request } = await safeQuery(
            `SELECT * FROM legal_revoke_requests WHERE id = $1`,
            [requestId]
        );
        
        if (!request.length) {
            return res.status(404).json({ error: 'Revoke request not found' });
        }
        
        if (request[0].status !== 'pending') {
            return res.status(400).json({ error: 'Request is not pending' });
        }
        
        // Update revoke request status
        await safeQuery(
            `UPDATE legal_revoke_requests
             SET status = 'rejected', reviewed_by = $1, reviewed_at = NOW()
             WHERE id = $2`,
            [adminId, requestId]
        );
        
        res.json({ message: 'Revocation request rejected' });
    } catch (e) {
        console.error('[legal] POST /admin/revoke-requests/:id/reject error:', e.message);
        res.status(500).json({ error: 'Failed to reject revoke request' });
    }
});

module.exports = router;