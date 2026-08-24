// routes/emissionFactors.js
// Emission Factor CRUD + Lifecycle + Approval Workflow
// Admin/org-scoped factor management with approval workflow

'use strict';

const router = require('express').Router();
const { safeQuery: query, withTransaction } = require('../db/pool');
const { authenticate } = require('../middleware/auth');
const { requirePlan } = require('../middleware/planGate');
const { writeLimiter } = require('../middleware/rateLimit');
const { requireRole } = require('../middleware/rbac');
const FactorResolutionService = require('../src/services/factorResolutionService.js');

// ── Rate limiters ────────────────────────────────────────────────────────────
const factorWriteLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  handler: (req, res) => res.status(429).json({ error: 'Too many factor write requests' })
});

const rateLimit = require('express-rate-limit');

// ── Helper functions ────────────────────────────────────────────────────────

const sanitiseText = (val, maxLen = 500) =>
  String(val || '')
    .replace(/<[^>]*>/g, '')
    .replace(/['"`;\\]/g, '')
    .trim()
    .slice(0, maxLen);

const safeUUID = (val) => {
  if (!val || typeof val !== 'string') return null;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val)) return null;
  return val;
};

const safeFloat = (val, min = 0, max = 1e12) => {
  const n = parseFloat(val);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
};

const safeInt = (val, min = 0, max = 2147483647) => {
  const n = parseInt(val, 10);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
};

const validDate = (val) => {
  if (!val || typeof val !== 'string') return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) return null;
  const d = new Date(val);
  if (isNaN(d.getTime())) return null;
  return val;
};

const dbErr = (res, context = 'Operation', err = null) => {
  if (err) console.error(`[EmissionFactors] ${context} error:`, err.message);
  const msg = process.env.NODE_ENV !== 'production'
    ? `${context} failed: ${err?.message}`
    : 'An error occurred. Please try again.';
  return res.status(500).json({ error: msg });
};

// ── Valid statuses and transitions ───────────────────────────────────────────

const VALID_STATUSES = ['DRAFT', 'PENDING_REVIEW', 'APPROVED', 'ACTIVE', 'SUPERSEDED', 'RETIRED', 'REJECTED'];

const TRANSITIONS = {
  submitter: {
    DRAFT: ['PENDING_REVIEW'],
    REJECTED: ['DRAFT'],
  },
  reviewer: {
    PENDING_REVIEW: ['APPROVED', 'REJECTED'],
  },
  approver: {
    APPROVED: ['ACTIVE'],
    REJECTED: ['DRAFT'],
  },
  admin: {
    DRAFT: ['PENDING_REVIEW', 'APPROVED', 'ACTIVE', 'RETIRED'],
    PENDING_REVIEW: ['APPROVED', 'REJECTED', 'ACTIVE'],
    APPROVED: ['ACTIVE', 'REJECTED'],
    ACTIVE: ['SUPERSEDED', 'RETIRED', 'REJECTED'],
    SUPERSEDED: ['RETIRED'],
    RETIRED: [],
    REJECTED: ['DRAFT'],
  },
};

const getAvailableTransitions = (currentState, userRole) => {
  const roleTransitions = TRANSITIONS[userRole] || TRANSITIONS.submitter;
  return roleTransitions[currentState] || [];
};

const resolveUserRole = async (userId) => {
  try {
    const { rows } = await query(
      `SELECT role FROM user_org_roles WHERE user_id = $1 LIMIT 1`,
      [userId]
    );
    const role = rows[0]?.role;
    return ['submitter', 'reviewer', 'approver', 'admin'].includes(role) ? role : 'submitter';
  } catch {
    return 'submitter';
  }
};

// ── Validation ──────────────────────────────────────────────────────────────

const validateFactorInput = (body) => {
  const errors = [];
  
  if (!body.factorCode) errors.push('factorCode is required');
  if (!body.name) errors.push('name is required');
  if (!body.category) errors.push('category is required');
  if (!body.subCategory) errors.push('subCategory is required');
  if (!body.factorValue && body.factorValue !== 0) errors.push('factorValue is required');
  if (!body.unitNumerator) errors.push('unitNumerator is required');
  if (!body.unitDenominator) errors.push('unitDenominator is required');
  if (!body.ghgScope || ![1, 2, 3].includes(body.ghgScope)) errors.push('ghgScope must be 1, 2, or 3');
  if (!body.geography) errors.push('geography is required');
  if (!body.source) errors.push('source is required');
  if (!body.sourceVersion) errors.push('sourceVersion is required');
  if (!body.effectiveFrom) errors.push('effectiveFrom is required (YYYY-MM-DD)');
  if (body.effectiveTo && !validDate(body.effectiveTo)) errors.push('effectiveTo must be YYYY-MM-DD');
  
  const factorVal = safeFloat(body.factorValue);
  if (factorVal === null) errors.push('factorValue must be a valid number');
  if (factorVal !== null && factorVal <= 0) errors.push('factorValue must be positive');
  
  if (body.effectiveTo && body.effectiveFrom && body.effectiveTo < body.effectiveFrom) {
    errors.push('effectiveTo must be after effectiveFrom');
  }
  
  return { valid: errors.length === 0, errors };
};

// ── GET /api/emissions/factors — List factors with filters ──────────────────

router.get('/', authenticate, async (req, res) => {
  try {
    const { 
      category, subCategory, ghgScope, geography, region, sector,
      source, status, isActive, isCustom, factorCode,
      page = 1, limit = 50, sortBy = 'source_version', sortOrder = 'DESC'
    } = req.query;

    let sql = `
      SELECT 
        ef.factor_id, ef.factor_code, ef.name, ef.description,
        ef.category, ef.sub_category, ef.factor_value,
        ef.unit_numerator, ef.unit_denominator, ef.ghg_scope,
        ef.geography, ef.region, ef.sector,
        ef.source, ef.source_version, ef.source_document_url,
        ef.effective_from, ef.effective_to,
        ef.uncertainty_pct, ef.quality_rating, ef.is_active,
        ef.is_custom, ef.status, ef.created_by, ef.created_at, ef.updated_at
      FROM emission_factors ef
      WHERE 1=1
    `;
    const params = [];
    let paramIndex = 1;

    if (category) { sql += ` AND ef.category = $${paramIndex++}`; params.push(category); }
    if (subCategory) { sql += ` AND ef.sub_category = $${paramIndex++}`; params.push(subCategory); }
    if (ghgScope) { sql += ` AND ef.ghg_scope = $${paramIndex++}`; params.push(parseInt(ghgScope)); }
    if (geography) { sql += ` AND ef.geography = $${paramIndex++}`; params.push(geography); }
    if (region) { sql += ` AND ef.region = $${paramIndex++}`; params.push(region); }
    if (sector) { sql += ` AND ef.sector = $${paramIndex++}`; params.push(sector); }
    if (source) { sql += ` AND ef.source = $${paramIndex++}`; params.push(source); }
    if (status) { sql += ` AND ef.status = $${paramIndex++}`; params.push(status); }
    if (isActive !== undefined) { sql += ` AND ef.is_active = $${paramIndex++}`; params.push(isActive === 'true'); }
    if (isCustom !== undefined) { sql += ` AND ef.is_custom = $${paramIndex++}`; params.push(isCustom === 'true'); }
    if (factorCode) { sql += ` AND ef.factor_code = $${paramIndex++}`; params.push(factorCode); }
    
    // Organization scoping for custom factors
    if (req.user.org_id) {
      sql += ` AND (ef.is_custom = FALSE OR ef.created_by = $${paramIndex++})`;
      params.push(req.user.id);
    }

    const validSortFields = ['source_version', 'effective_from', 'created_at', 'factor_code', 'name'];
    const sortField = validSortFields.includes(sortBy) ? sortBy : 'source_version';
    const sortDir = sortOrder.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
    
    sql += ` ORDER BY ${sortField} ${sortDir}`;
    
    const offset = (parseInt(page) - 1) * parseInt(limit);
    sql += ` LIMIT $${paramIndex++} OFFSET $${paramIndex++}`;
    params.push(parseInt(limit), offset);

    const { rows } = await query(sql, params);

    // Get total count
    let countSql = `SELECT COUNT(*) FROM emission_factors ef WHERE 1=1`;
    const countParams = [];
    let countParamIndex = 1;
    
    if (category) { countSql += ` AND ef.category = $${countParamIndex++}`; countParams.push(category); }
    if (subCategory) { countSql += ` AND ef.sub_category = $${countParamIndex++}`; countParams.push(subCategory); }
    if (ghgScope) { countSql += ` AND ef.ghg_scope = $${countParamIndex++}`; countParams.push(parseInt(ghgScope)); }
    if (geography) { countSql += ` AND ef.geography = $${countParamIndex++}`; countParams.push(geography); }
    if (region) { countSql += ` AND ef.region = $${countParamIndex++}`; countParams.push(region); }
    if (sector) { countSql += ` AND ef.sector = $${countParamIndex++}`; countParams.push(sector); }
    if (source) { countSql += ` AND ef.source = $${countParamIndex++}`; countParams.push(source); }
    if (status) { countSql += ` AND ef.status = $${countParamIndex++}`; countParams.push(status); }
    if (isActive !== undefined) { countSql += ` AND ef.is_active = $${countParamIndex++}`; countParams.push(isActive === 'true'); }
    if (isCustom !== undefined) { countSql += ` AND ef.is_custom = $${countParamIndex++}`; countParams.push(isCustom === 'true'); }
    if (factorCode) { countSql += ` AND ef.factor_code = $${countParamIndex++}`; countParams.push(factorCode); }
    if (req.user.org_id) {
      countSql += ` AND (ef.is_custom = FALSE OR ef.created_by = $${countParamIndex++})`;
      countParams.push(req.user.id);
    }

    const { rows: countRows } = await query(countSql, countParams);
    const total = parseInt(countRows[0].count);

    res.json({
      factors: rows,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        totalPages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (err) { dbErr(res, 'List factors', err); }
});

// ── GET /api/emissions/factors/:factorCode — Get factor with versions ───────

router.get('/:factorCode', authenticate, async (req, res) => {
  try {
    const { factorCode } = req.params;
    const cleanCode = sanitiseText(factorCode, 50);
    
    // Get factor
    const { rows: factorRows } = await query(
      `SELECT * FROM emission_factors WHERE factor_code = $1`,
      [cleanCode]
    );
    
    if (!factorRows.length) {
      return res.status(404).json({ error: 'Factor not found' });
    }
    
    const factor = factorRows[0];
    
    // Check organization access for custom factors
    if (factor.is_custom && factor.created_by !== req.user.id && factor.created_by !== req.user.org_id) {
      return res.status(403).json({ error: 'Not authorized to view this factor' });
    }
    
    // Get versions
    const { rows: versionRows } = await query(
      `SELECT * FROM emission_factor_versions 
       WHERE factor_id = $1 
       ORDER BY effective_from DESC`,
      [factor.factor_id]
    );
    
    res.json({ 
      factor: factorRows[0],
      versions: versionRows 
    });
  } catch (err) { dbErr(res, 'Get factor', err); }
});

// ── POST /api/emissions/factors — Create draft factor ──────────────────────

router.post('/', authenticate, requirePlan('growth'), writeLimiter, async (req, res) => {
  try {
    const validation = validateFactorInput(req.body);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.errors.join(', ') });
    }

    const {
      factorCode, name, description, category, subCategory,
      factorValue, unitNumerator, unitDenominator, ghgScope,
      geography, region, sector, source, sourceVersion,
      sourceDocumentUrl, effectiveFrom, effectiveTo,
      uncertaintyPct, qualityRating, isCustom
    } = req.body;

    const cleanFactorCode = sanitiseText(factorCode, 50);
    const cleanName = sanitiseText(name, 200);
    const cleanDescription = sanitiseText(description, 1000);
    const cleanCategory = sanitiseText(category, 100);
    const cleanSubCategory = sanitiseText(subCategory, 100);
    const cleanUnitNumerator = sanitiseText(unitNumerator, 50);
    const cleanUnitDenominator = sanitiseText(unitDenominator, 50);
    const cleanGeography = sanitiseText(geography, 100);
    const cleanRegion = sanitiseText(region, 100);
    const cleanSector = sanitiseText(sector, 100);
    const cleanSource = sanitiseText(source, 100);
    const cleanSourceVersion = sanitiseText(sourceVersion, 50);
    const cleanSourceDocumentUrl = sanitiseText(sourceDocumentUrl, 500);
    const cleanUncertaintyPct = safeFloat(uncertaintyPct, 0, 100);
    const cleanQualityRating = sanitiseText(qualityRating, 20);

    try {
      const { rows } = await withTransaction(async (client) => {
        // Check if factor code exists
        const { rows: existing } = await client.query(
          `SELECT factor_id FROM emission_factors WHERE factor_code = $1`,
          [cleanFactorCode]
        );
        if (existing.length) {
          throw new Error('Factor code already exists');
        }

        const { rows } = await client.query(
          `INSERT INTO emission_factors (
            factor_code, name, description, category, sub_category,
            factor_value, unit_numerator, unit_denominator, ghg_scope,
            geography, region, sector, source, source_version,
            source_document_url, effective_from, effective_to,
            uncertainty_pct, quality_rating, is_active, is_custom,
            status, created_by, created_at
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12,
            $13, $14, $15, $16, $17, $18, $19, $20, 'DRAFT', $20, NOW()
          ) RETURNING *`,
          [
            cleanFactorCode, cleanName, cleanDescription, cleanCategory, cleanSubCategory,
            factorValue, cleanUnitNumerator, cleanUnitDenominator, ghgScope,
            cleanGeography, cleanRegion, cleanSector, cleanSource, cleanSourceVersion,
            cleanSourceDocumentUrl, effectiveFrom, effectiveTo,
            cleanUncertaintyPct, cleanQualityRating, true, isCustom || false
          ]
        );

        // Create initial version record
        await client.query(
          `INSERT INTO emission_factor_versions (
            factor_id, factor_value, unit_numerator, unit_denominator,
            effective_from, effective_to, change_reason, changed_by, created_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())`,
          [
            rows[0].factor_id, factorValue, cleanUnitNumerator, cleanUnitDenominator,
            effectiveFrom, effectiveTo, 'Initial version', req.user.id
          ]
        );

        return rows;
      });

      res.status(201).json({ 
        success: true, 
        message: 'Factor created in DRAFT state',
        factor: rows[0] 
      });
    } catch (err) {
      if (err.message === 'Factor code already exists') {
        return res.status(409).json({ error: err.message });
      }
      throw err;
    }
  } catch (err) { dbErr(res, 'Create factor', err); }
});

// ── PATCH /api/emissions/factors/:factorCode — Update draft factor ──────────

router.patch('/:factorCode', authenticate, requirePlan('growth'), writeLimiter, async (req, res) => {
  try {
    const { factorCode } = req.params;
    const cleanCode = sanitiseText(factorCode, 50);
    
    // Get current factor
    const { rows: existing } = await query(
      `SELECT * FROM emission_factors WHERE factor_code = $1`,
      [cleanCode]
    );
    
    if (!existing.length) {
      return res.status(404).json({ error: 'Factor not found' });
    }
    
    const factor = existing[0];
    
    // Only DRAFT factors can be modified
    if (factor.status !== 'DRAFT') {
      return res.status(400).json({ 
        error: `Cannot modify factor in ${factor.status} state. Only DRAFT factors can be edited.` 
      });
    }
    
    // Authorization: only creator or admin can edit
    if (factor.created_by !== req.user.id) {
      const { rows: roleRows } = await query(
        `SELECT role FROM user_org_roles WHERE user_id = $1 LIMIT 1`,
        [req.user.id]
      );
      if (!roleRows.length || roleRows[0].role !== 'admin') {
        return res.status(403).json({ error: 'Not authorized to modify this factor' });
      }
    }

    // Build update
    const allowedFields = [
      'name', 'description', 'sub_category', 'factor_value', 'unit_numerator',
      'unit_denominator', 'geography', 'region', 'sector', 'source',
      'source_version', 'source_document_url', 'effective_from', 'effective_to',
      'uncertainty_pct', 'quality_rating', 'is_active'
    ];

    const updates = [];
    const params = [factor.factor_id];
    let paramIndex = 2;

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        updates.push(`${field} = $${paramIndex++}`);
        params.push(req.body[field]);
      }
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No valid fields to update' });
    }

    updates.push('updated_at = NOW()');

    const { rows } = await query(
      `UPDATE emission_factors SET ${updates.join(', ')} WHERE factor_id = $1 RETURNING *`,
      params
    );

    res.json({ success: true, factor: rows[0] });
  } catch (err) { dbErr(res, 'Update factor', err); }
});

// ── POST /api/emissions/factors/:factorCode/versions — Create new version ──

router.post('/:factorCode/versions', authenticate, requirePlan('growth'), writeLimiter, async (req, res) => {
  try {
    const { factorCode } = req.params;
    const cleanCode = sanitiseText(factorCode, 50);
    const { factorValue, unitNumerator, unitDenominator, effectiveFrom, effectiveTo, changeReason } = req.body;

    if (!factorValue || !unitNumerator || !unitDenominator || !effectiveFrom) {
      return res.status(400).json({ error: 'factorValue, unitNumerator, unitDenominator, effectiveFrom are required' });
    }

    const { rows: factorRows } = await query(
      `SELECT factor_id FROM emission_factors WHERE factor_code = $1`,
      [sanitiseText(factorCode, 50)]
    );

    if (!factorRows.length) {
      return res.status(404).json({ error: 'Factor not found' });
    }

    const factorId = factorRows[0].factor_id;

    const { rows } = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `INSERT INTO emission_factor_versions (
          factor_id, factor_value, unit_numerator, unit_denominator,
          effective_from, effective_to, change_reason, changed_by
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
        [factorId, factorValue, unitNumerator, unitDenominator, effectiveFrom, effectiveTo || null, changeReason, req.user.id]
      );

      // Update the base factor's current value if this version is the latest
      await client.query(
        `UPDATE emission_factors 
         SET factor_value = $1, unit_numerator = $2, unit_denominator = $3, 
             effective_from = $4, effective_to = $5, updated_at = NOW()
         WHERE factor_id = $6`,
        [factorValue, unitNumerator, unitDenominator, effectiveFrom, effectiveTo || null, factorId]
      );

      return rows;
    });

    res.status(201).json({ success: true, version: rows[0] });
  } catch (err) { dbErr(res, 'Create factor version', err); }
});

// ── State transition endpoints ──────────────────────────────────────────────

const transitionFactorState = async (req, res, targetState, actionName) => {
  try {
    const { factorCode } = req.params;
    const cleanCode = sanitiseText(factorCode, 50);
    const { comment } = req.body;

    const { rows: existing } = await query(
      `SELECT * FROM emission_factors WHERE factor_code = $1`,
      [sanitiseText(factorCode, 50)]
    );

    if (!existing.length) {
      return res.status(404).json({ error: 'Factor not found' });
    }

    const factor = existing[0];
    const userRole = await resolveUserRole(req.user.id);
    const availableTransitions = getAvailableTransitions(factor.status, userRole);

    if (!availableTransitions.includes(targetState)) {
      return res.status(403).json({ 
        error: `Cannot ${actionName} factor from ${factor.status} to ${targetState} with role ${userRole}` 
      });
    }

    // Authorization checks
    if (factor.created_by !== req.user.id) {
      const { rows: roleRows } = await query(
        `SELECT role FROM user_org_roles WHERE user_id = $1 LIMIT 1`,
        [req.user.id]
      );
      const isAdmin = roleRows.length && roleRows[0].role === 'admin';
      if (!isAdmin && userRole !== 'admin') {
        return res.status(403).json({ error: 'Not authorized to modify this factor' });
      }
    }

    // For SUPERSEDED/RETIRED, require factor to be ACTIVE
    if ((targetState === 'SUPERSEDED' || targetState === 'RETIRED') && factor.status !== 'ACTIVE') {
      return res.status(400).json({ error: `Can only ${actionName.toLowerCase()} an ACTIVE factor` });
    }

    const { rows } = await query(
      `UPDATE emission_factors 
       SET status = $1, updated_at = NOW(),
           ${targetState === 'ACTIVE' ? 'approved_by = $3, approved_at = NOW(),' : ''}
           ${targetState === 'SUPERSEDED' ? 'superseded_by = $3, superseded_at = NOW(),' : ''}
           ${targetState === 'RETIRED' ? 'retired_by = $3, retired_at = NOW(),' : ''}
           ${targetState === 'REJECTED' ? 'rejected_by = $3, rejected_at = NOW(), rejection_reason = $4,' : ''}
           updated_at = NOW()
       WHERE factor_code = $2
       RETURNING *`,
      [targetState, sanitiseText(factorCode, 50), req.user.id, comment || null]
    );

    res.json({ 
      success: true, 
      message: `Factor ${actionName.toLowerCase()} successfully`,
      factor: rows[0] 
    });
  } catch (err) { dbErr(res, `${actionName} factor`, err); }
};

// POST /api/emissions/factors/:factorCode/submit — Submit for review
router.post('/:factorCode/submit', authenticate, requirePlan('growth'), writeLimiter, (req, res) => 
  transitionFactorState(req, res, 'PENDING_REVIEW', 'Submit'));

// POST /api/emissions/factors/:factorCode/approve — Approve factor
router.post('/:factorCode/approve', authenticate, requirePlan('growth'), writeLimiter, (req, res) => 
  transitionFactorState(req, res, 'APPROVED', 'Approve'));

// POST /api/emissions/factors/:factorCode/activate — Activate factor
router.post('/:factorCode/activate', authenticate, requirePlan('growth'), writeLimiter, (req, res) => 
  transitionFactorState(req, res, 'ACTIVE', 'Activate'));

// POST /api/emissions/factors/:factorCode/supersede — Supersede factor
router.post('/:factorCode/supersede', authenticate, requirePlan('growth'), writeLimiter, (req, res) => 
  transitionFactorState(req, res, 'SUPERSEDED', 'Supersede'));

// POST /api/emissions/factors/:factorCode/retire — Retire factor
router.post('/:factorCode/retire', authenticate, requirePlan('growth'), writeLimiter, (req, res) => 
  transitionFactorState(req, res, 'RETIRED', 'Retire'));

// POST /api/emissions/factors/:factorCode/reject — Reject factor
router.post('/:factorCode/reject', authenticate, requirePlan('growth'), writeLimiter, (req, res) => 
  transitionFactorState(req, res, 'REJECTED', 'Reject'));

// ── GET /api/emissions/factors/:factorCode/history — Get factor state history ──

router.get('/:factorCode/history', authenticate, async (req, res) => {
  try {
    const { factorCode } = req.params;
    const cleanCode = sanitiseText(factorCode, 50);

    // Get factor with state change history from audit_log
    const { rows: factorRows } = await query(
      `SELECT * FROM emission_factors WHERE factor_code = $1`,
      [sanitiseText(factorCode, 50)]
    );

    if (!factorRows.length) {
      return res.status(404).json({ error: 'Factor not found' });
    }

    const factor = factorRows[0];

    // Get audit log for this factor
    const { rows: auditRows } = await query(
      `SELECT al.*, u.email as user_email, u.full_name as user_name
       FROM audit_log al
       LEFT JOIN users u ON u.id = al.user_id
       WHERE al.entity = 'emission_factor' AND al.entity_id = $1
       ORDER BY al.created_at DESC`,
      [factor.factor_id]
    );

    // Get version history
    const { rows: versionRows } = await query(
      `SELECT * FROM emission_factor_versions 
       WHERE factor_id = $1 
       ORDER BY effective_from DESC`,
      [factor.factor_id]
    );

    res.json({ 
      factor, 
      auditLog: auditRows,
      versions: versionRows 
    });
  } catch (err) { dbErr(res, 'Get factor history', err); }
});

module.exports = router;