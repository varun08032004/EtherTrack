// routes/emissions.js
// ── Fix log:
//    [FIX-CEA-KWH]       kWh factors corrected 0.727 → 0.000727 tCO₂e/kWh
//    [FEAT-AI-AUDIT]     Optional AI audit payload on POST /log
//    [FIX-BULK-COUNT]    inserted now tracks actual rowCount, not loop index.
//                        ON CONFLICT DO NOTHING no longer inflates the count.
//                        duplicates returned separately so frontend can show
//                        "847 imported · 12 duplicates skipped · 3 errors"
//    [FIX-BULK-LIMIT]    Raised from 2000 → 20000 rows per batch to match
//                        the frontend's 20k cap.
//    [FEAT-SSE]          GET /stream — Server-Sent Events endpoint.
//                        POST /log and POST /bulk both call broadcastUpdate()
//                        so every connected tab receives a "refresh" event
//                        immediately after a write, making metric cards,
//                        the GHG ledger and analytics update without polling.
//    [FIX-CONFLICT-KEY]  Bulk insert now uses a named unique constraint
//                        (uc_emission_user_date_activity_qty) so ON CONFLICT
//                        targets only true duplicates, not any constraint.
//                        Falls back gracefully if constraint doesn't exist yet.
//    [FEAT-BULK-DELETE]  POST /bulk-delete — deletes multiple records in one
//                        request. Validates all IDs, deletes in one query,
//                        broadcasts SSE delete + bulk_delete events.

'use strict';

const router = require('express').Router();
const { safeQuery: query } = require('../db/pool');
const { authenticate }     = require('../middleware/auth');
const { createNotification } = require('./notifications');
const { requirePlan }      = require('../middleware/planGate');
const { writeLimiter }     = require('../middleware/rateLimit');
const { hasPermission }    = require('../middleware/rbac');
const { getEmissionsSummary } = require('../services/cacheStrategy');
const FactorResolutionService = require('../src/services/factorResolutionService');
const ManualEntryAdapter = require('../src/services/ingestion/manualEntryAdapter');
const FileImportAdapter = require('../src/services/ingestion/file/fileImportAdapter');
const multer = require('multer');

const upload = multer({
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB
    files: 1
  },
  fileFilter: (req, file, cb) => {
    const allowedMimes = [
      'text/csv',
      'application/csv',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    ];
    const allowedExts = ['.csv', '.xls', '.xlsx'];
    const ext = file.originalname.toLowerCase().substring(file.originalname.lastIndexOf('.'));
    
    if (allowedMimes.includes(file.mimetype) || allowedExts.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only CSV, XLS, and XLSX files are allowed.'));
    }
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// [FEAT-ORG-LEDGER] Shared org emissions ledger
// Business accounts (req.user.org_id set) share ONE emissions ledger across
// their team instead of each member having a siloed set of records. Access
// is gated by the existing team_role permission map in middleware/rbac.js:
//   emissions:read   → owner, admin, manager, auditor, viewer (everyone)
//   emissions:write  → owner, admin, manager
//   emissions:delete → owner, admin
// Individual accounts (no org_id) are completely unaffected — they keep
// today's behaviour of managing only their own records, unrestricted.
// ─────────────────────────────────────────────────────────────────────────────
function canAccessEmissions(req, action) {
  if (!req.user.org_id) return true; // solo individual — always allowed on own data
  return hasPermission(req.user.team_role || 'viewer', `emissions:${action}`);
}

// Resolve the WHERE clause + param used to scope a query to "this ledger" —
// the org's shared ledger for business accounts, or just this person's own
// records for individuals. Keeps every route consistent in one place.
function ledgerScope(req, paramIndex = 1) {
  if (req.user.org_id) {
    return { clause: `org_id = $${paramIndex}`, value: req.user.org_id };
  }
  return { clause: `user_id = $${paramIndex}`, value: req.user.id };
}

// ─────────────────────────────────────────────────────────────────────────────
// [FEAT-SSE] In-memory SSE client registry
// ─────────────────────────────────────────────────────────────────────────────
const sseClients = new Map();

function addSseClient(keys, res) {
  const keyArr = (Array.isArray(keys) ? keys : [keys]).filter(Boolean);
  for (const k of keyArr) {
    if (!sseClients.has(k)) sseClients.set(k, new Set());
    sseClients.get(k).add(res);
  }
  return () => {
    for (const k of keyArr) {
      sseClients.get(k)?.delete(res);
      if (sseClients.get(k)?.size === 0) sseClients.delete(k);
    }
  };
}

function broadcastUpdate(userId, event = 'emission_update', payload = {}) {
  const clients = sseClients.get(String(userId));
  if (!clients || clients.size === 0) return;
  const data = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of clients) {
    try { res.write(data); } catch (_) {}
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// HELPERS
// ─────────────────────────────────────────────────────────────────────────────
const sanitiseText = (val, maxLen = 500) =>
  String(val || '')
    .replace(/<[^>]*>/g, '')
    .replace(/['"`;\\]/g, '')
    .trim()
    .slice(0, maxLen);

const safeInt = (val, min = 0, max = 2_147_483_647) => {
  const n = parseInt(val, 10);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
};

const safeFloat = (val, min = 0, max = 1e12) => {
  const n = parseFloat(val);
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
};

const safeYear  = (val) => safeInt(val, 2000, 2100);
const safeScope = (val) => safeInt(val, 1, 3);

const safeDate = (val) => {
  if (!val || typeof val !== 'string') return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(val)) return null;
  const d = new Date(val);
  if (isNaN(d.getTime())) return null;
  if (d > new Date(Date.now() + 86_400_000)) return null;
  return val;
};

const safeUUID = (val) => {
  if (!val || typeof val !== 'string') return null;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val)) return null;
  return val;
};

// ─────────────────────────────────────────────────────────────────────────────
// Manual Entry Adapter (Canonical Ingestion Pipeline)
// ─────────────────────────────────────────────────────────────────────────────
let manualEntryAdapter = null;

async function getManualEntryAdapter() {
  if (!manualEntryAdapter) {
    const { ManualEntryAdapter } = require('../src/services/ingestion/manualEntryAdapter');
    manualEntryAdapter = new ManualEntryAdapter();
    await manualEntryAdapter.initialize();
  }
  return manualEntryAdapter;
}

const dbErr = (res, context = 'Operation', err = null) => {
  if (err) console.error(`[Emissions] ${context} error:`, err.message);
  return res.status(500).json({
    error: process.env.NODE_ENV !== 'production'
      ? `${context} failed: ${err?.message}`
      : 'An error occurred. Please try again.',
  });
};

// ─────────────────────────────────────────────────────────────────────────────
// [FEAT-AI-AUDIT] Validate and sanitise optional AI audit payload
// ─────────────────────────────────────────────────────────────────────────────
const VALID_EXTRACTION_METHODS = ['manual', 'plain-text', 'pdf-text', 'ocr-image', 'ocr-scanned-pdf'];
const VALID_CONFIDENCE_TIERS   = ['high', 'medium', 'low'];

const buildAiAudit = (raw) => {
  if (!raw || typeof raw !== 'object') return null;
  const extractionMethod = VALID_EXTRACTION_METHODS.includes(raw.extractionMethod)
    ? raw.extractionMethod : 'manual';
  const confidenceTier = VALID_CONFIDENCE_TIERS.includes(raw.confidenceTier)
    ? raw.confidenceTier : null;
  const ocrConfidence  = (raw.ocrConfidence == null) ? null : safeFloat(raw.ocrConfidence, 0, 100);
  const sourceFileName = raw.sourceFileName ? sanitiseText(raw.sourceFileName, 255) : null;
  const wasEdited      = raw.wasEdited === true;
  let autoExtracted    = null;
  if (raw.autoExtracted && typeof raw.autoExtracted === 'object') {
    autoExtracted = {
      activity: sanitiseText(raw.autoExtracted.activity, 200) || null,
      quantity: safeFloat(raw.autoExtracted.quantity, 0, 1e9),
      date:     safeDate(raw.autoExtracted.date),
      notes:    sanitiseText(raw.autoExtracted.notes, 500) || null,
    };
  }
  return { extractionMethod, confidenceTier, ocrConfidence, sourceFileName, wasEdited, autoExtracted, recordedAt: new Date().toISOString() };
};

// ─────────────────────────────────────────────────────────────────────────────
// Server-side emission factor verification — Canonical Compatibility Wrapper
// ─────────────────────────────────────────────────────────────────────────────
// Delegates to CalculationEngine for canonical factor resolution and calculation

const verifyCO2e = async (activity, quantity, claimedCo2e, date) => {
  try {
    const { CalculationEngine } = require('../src/services/calculationEngine');
    const engine = new CalculationEngine();
    await engine.initialize();
    
    const result = await engine.calculate({
      activityType: activity,
      ghgpScope: 2,
      ghgpCategory: activity,
      quantity,
      unit: 'kWh',
      activityDate: date || new Date().toISOString().split('T')[0],
      geography: 'INDIA',
      sector: 'ALL',
      methodologyId: 'GHG_PROTOCOL_CORPORATE',
      methodologyVersion: '2015',
      qualityTier: 'MEASURED',
      calculationMethod: 'ACTIVITY_FACTOR',
      formulaId: 'ACTIVITY_FACTOR_V1',
      formulaVersion: '1.0.0',
      metadata: {},
      requestedBy: 'verifyCO2e-compat',
      requestedAt: new Date().toISOString()
    });
    
    const expected = result.calculatedValue;
    return Math.abs(expected - claimedCo2e) / Math.max(expected, 0.0001) < 0.02;
  } catch (err) {
    console.warn('[verifyCO2e] Factor resolution failed:', err.message);
    return true; // Lenient: allow entry if factor resolution fails
  }
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/emissions/stream
// ─────────────────────────────────────────────────────────────────────────────
router.get('/stream', authenticate, (req, res) => {
  res.setHeader('Content-Type',  'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection',    'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  res.write('event: connected\ndata: {"ok":true}\n\n');

  const heartbeat = setInterval(() => {
    try { res.write(':heartbeat\n\n'); } catch (_) { cleanup(); }
  }, 25_000);

  const cleanup = addSseClient(
    [String(req.user.id), req.user.org_id ? String(req.user.org_id) : null],
    res
  );
  req.on('close', () => { clearInterval(heartbeat); cleanup(); });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/emissions/my
// ─────────────────────────────────────────────────────────────────────────────
router.get('/my', authenticate, async (req, res) => {
  try {
    const { rows } = await query(
      `SELECT
         COALESCE(SUM(total_emissions), 0) AS total_emitted,
         COALESCE(SUM(credits_offset),  0) AS total_offset,
         COALESCE(SUM(net_emissions),   0) AS net_emissions,
         COUNT(*)                          AS report_count
       FROM emission_reports
       WHERE user_id = $1`,
      [req.user.id]
    );
    res.json({
      totalEmitted: parseFloat(rows[0].total_emitted),
      totalOffset:  parseInt(rows[0].total_offset,  10),
      netEmissions: parseFloat(rows[0].net_emissions),
      reportCount:  parseInt(rows[0].report_count,  10),
    });
  } catch (err) { dbErr(res, 'Emissions summary', err); }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/emissions/activities
// ─────────────────────────────────────────────────────────────────────────────
router.get('/activities', authenticate, async (req, res) => {
  const year  = safeYear(req.query.year);
  const scope = req.query.scope ? safeScope(req.query.scope) : null;
  const from  = req.query.from  ? safeDate(req.query.from)   : null;
  const to    = req.query.to    ? safeDate(req.query.to)     : null;
  const limit = Math.min(safeInt(req.query.limit, 1, 1000) ?? 500, 1000);

  if (req.query.year  && year  === null) return res.status(400).json({ error: 'Invalid year parameter' });
  if (req.query.scope && scope === null) return res.status(400).json({ error: 'Invalid scope — must be 1, 2, or 3' });
  if (req.query.from  && from  === null) return res.status(400).json({ error: 'Invalid from date — use YYYY-MM-DD' });
  if (req.query.to    && to    === null) return res.status(400).json({ error: 'Invalid to date — use YYYY-MM-DD' });
  if (from && to && from > to)           return res.status(400).json({ error: 'from date must be before to date' });

  if (!canAccessEmissions(req, 'read')) {
    return res.status(403).json({ error: 'Your role does not have access to emissions data' });
  }

  try {
    const scope   = ledgerScope(req, 1);
    const params  = [scope.value];
    const clauses = [scope.clause];

    if (year  !== null) { params.push(year);  clauses.push(`EXTRACT(YEAR FROM date) = $${params.length}`); }
    if (scope !== null) { params.push(scope); clauses.push(`scope = $${params.length}`); }
    if (from)           { params.push(from);  clauses.push(`date >= $${params.length}`); }
    if (to)             { params.push(to);    clauses.push(`date <= $${params.length}`); }
    params.push(limit);

    const { rows } = await query(
      `SELECT ea.id, ea.date, ea.activity, ea.quantity, ea.unit, ea.scope, ea.category,
              ea.factor, ea.co2e, ea.source, ea.verified, ea.notes, ea.ai_audit,
              ea.created_at, ea.logged_at, ea.approval_state,
              ea.user_id, u.full_name AS logged_by_name
       FROM emission_activities ea
       LEFT JOIN users u ON u.id = ea.user_id
       WHERE ${clauses.join(' AND ')}
       ORDER BY ea.date DESC
       LIMIT $${params.length}`,
      params
    );
    res.json({ activities: rows, count: rows.length });
  } catch (err) { dbErr(res, 'Fetch activities', err); }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/emissions/log
// ─────────────────────────────────────────────────────────────────────────────
// Manual entry via canonical ingestion pipeline
router.post('/log', authenticate, requirePlan('growth'), writeLimiter, async (req, res) => {
  if (!canAccessEmissions(req, 'write')) {
    return res.status(403).json({ error: 'Your role cannot log emissions — ask an org admin or manager' });
  }

  const { 
    date, activity, quantity, unit, scope, category, 
    factor, co2e, notes, source, aiAudit,
    // Extended fields for canonical pipeline
    methodologyId, methodologyVersion, qualityTier,
    factorCode, factorVersionId,
    calculationMethod, formulaId, formulaVersion,
    geography, region, sector,
    businessUnitId, facilityId, assetId, emissionSourceId,
    periodId,
    idempotencyKey,
    metadata
  } = req.body;

  // Sanitize and validate basic fields (backward compatibility)
  const cleanDate     = safeDate(date);
  const cleanActivity = sanitiseText(activity, 200);
  const cleanQty      = safeFloat(quantity, 0.000001, 1e9);
  const cleanUnit     = sanitiseText(unit,     50);
  const cleanScope    = safeScope(scope);
  const cleanCategory = sanitiseText(category, 200);
  const cleanFactor   = safeFloat(factor,  0, 1e6);
  const cleanCo2e     = safeFloat(co2e,    0, 1e9);
  const cleanNotes    = sanitiseText(notes,  500);
  const cleanSource   = sanitiseText(source, 200);
  const cleanAiAudit  = buildAiAudit(aiAudit);

  if (!cleanDate)          return res.status(400).json({ error: 'Invalid or future date — use YYYY-MM-DD' });
  if (!cleanActivity)      return res.status(400).json({ error: 'activity is required' });
  if (cleanQty === null)   return res.status(400).json({ error: 'quantity must be a positive number' });
  if (cleanScope === null) return res.status(400).json({ error: 'scope must be 1, 2, or 3' });
  if (cleanCo2e === null)  return res.status(400).json({ error: 'co2e must be a non-negative number' });

  try {
    const adapter = await getManualEntryAdapter();
    
    const result = await manualEntryAdapter.processManualEntry(req.body, {
      userId: req.user.id,
      organizationId: req.user.org_id || '00000000-0000-0000-0000-000000000001',
      businessUnitId: req.body.businessUnitId,
      facilityId: req.body.facilityId,
      assetId: req.body.assetId,
      emissionSourceId: req.body.emissionSourceId,
      requestedBy: req.user.id,
      idempotencyKey: req.body.idempotencyKey,
      reportingPeriodId: req.body.periodId,
      metadata: req.body.metadata
    });

    if (!result.success) {
      return res.status(400).json({ 
        error: 'Calculation failed', 
        errors: result.errors,
        warnings: result.warnings,
        inputHash: result.inputHash,
        calculationHash: result.calculationHash
      });
    }

    // Broadcast update for org-shared ledger
    broadcastUpdate(String(req.user.org_id || req.user.id), 'emission_update', {
      action:   'log',
      record:   result.calculation,
      co2e:     result.calculation?.calculatedValue,
      scope:    req.body.scope || '2',
      activity: req.body.activity,
    });

    // Notify if significant emission
    if (result.calculation?.calculatedValue && result.calculation.calculatedValue >= 0.1) {
      createNotification(
        req.user.id, 'EMISSION', '🌿 Emission Logged',
        `${cleanActivity} — ${cleanQty} ${cleanUnit || ''} = ${result.calculation.calculatedValue.toFixed(4)} tCO₂e (Scope ${cleanScope})`,
        '/emission-tracking',
        { activity: cleanActivity, co2e: result.calculation.calculatedValue, scope: cleanScope, date: cleanDate }
      ).catch(() => {});
    }

    // Build response with canonical calculation data
    const response = {
      message: 'Activity logged',
      ingestion: {
        jobId: result.ingestionId,
        sourceType: 'MANUAL',
        status: 'COMPLETED'
      },
      calculation: {
        calculationId: result.calculation?.calculationId,
        calculatedValue: result.calculation?.calculatedValue,
        calculatedUnit: result.calculation?.calculatedUnit,
        factorVersionId: result.calculation?.factorVersionId,
        methodologyVersion: result.calculation?.methodologyVersion,
        formulaId: result.calculation?.formulaId,
        formulaVersion: result.calculation?.formulaVersion,
        engineVersion: result.calculation?.engineVersion,
        inputHash: result.inputHash,
        calculationHash: result.calculationHash,
        provenance: result.calculation?.provenance
      },
      activity: {
        activityId: result.activity?.activityId,
        activityType: req.body.activity,
        quantity: req.body.quantity,
        unit: req.body.unit,
        activityDate: req.body.date,
        scope: req.body.scope,
        category: req.body.category,
        factor: req.body.factor,
        co2e: result.calculation?.calculatedValue
      }
    };

    res.status(201).json(response);
    
    // Invalidate emissions log cache for the org/user
    require('../services/cacheStrategy').invalidate(`emissions:log:${req.user.org_id || req.user.id}`);
  } catch (err) { 
    dbErr(res, 'Log emission', err); 
  }
});

    // ─────────────────────────────────────────────────────────────────────────────
// POST /api/emissions/bulk
// ─────────────────────────────────────────────────────────────────────────────
router.post('/bulk', authenticate, requirePlan('growth'), writeLimiter, async (req, res) => {
  if (!canAccessEmissions(req, 'write')) {
    return res.status(403).json({ error: 'Your role cannot log emissions — ask an org admin or manager' });
  }

  const { records } = req.body;

  if (!Array.isArray(records) || records.length === 0)
    return res.status(400).json({ error: 'records must be a non-empty array' });
  if (records.length > 20_000)
    return res.status(400).json({ error: 'Maximum 20,000 records per bulk import' });

  const valid      = [];
  const errSkipped = [];

  for (const r of records) {
    const cleanDate     = safeDate(r.date);
    const cleanActivity = sanitiseText(r.activity, 200);
    const cleanQty      = safeFloat(r.quantity ?? r.qty, 0.000001, 1e9);
    const cleanScope    = r.scope ? safeScope(r.scope) : null;
    const cleanCo2e     = safeFloat(r.co2e, 0, 1e9);

    if (!cleanDate || !cleanActivity || cleanQty === null) {
      errSkipped.push({
        activity: r.activity || '?',
        date:     r.date     || '?',
        reason:   !cleanDate     ? 'Invalid date'
                : !cleanActivity ? 'Missing activity'
                :                  'Invalid quantity',
      });
      continue;
    }

    valid.push({
      date:     cleanDate,
      activity: cleanActivity,
      quantity: cleanQty,
      unit:     sanitiseText(r.unit,     50) || null,
      scope:    cleanScope,
      category: sanitiseText(r.category, 200) || null,
      factor:   safeFloat(r.factor, 0, 1e6) ?? null,
      co2e:     cleanCo2e ?? 0,
      notes:    sanitiseText(r.notes,  500) || null,
      source:   sanitiseText(r.source, 200) || null,
    });
  }

  if (valid.length === 0)
    return res.status(400).json({ error: 'No valid records after validation', errSkipped });

  let inserted   = 0;
  let duplicates = 0;

  try {
    await query('BEGIN');

    // Build batch INSERT with multi-row VALUES (eliminates N+1)
    const batchValues = [];
    const batchParams = [];
    let paramIndex = 1;

    for (const r of valid) {
      batchValues.push(
        `($${paramIndex},$${paramIndex+1},$${paramIndex+2},$${paramIndex+3},$${paramIndex+4},$${paramIndex+5},$${paramIndex+6},$${paramIndex+7},$${paramIndex+8},$${paramIndex+9},$${paramIndex+10},$${paramIndex+11},$${paramIndex+12},NOW())`
      );
      batchParams.push(
        req.user.id, req.user.org_id || null, r.date, r.activity, r.quantity, r.unit,
        r.scope, r.category, r.factor, r.co2e, r.notes, r.source
      );
      paramIndex += 13;
    }

    if (batchValues.length > 0) {
      try {
        const batchQuery = `
          INSERT INTO emission_activities
            (user_id, org_id, date, activity, quantity, unit, scope, category, factor, co2e, notes, source, logged_at)
          VALUES ${batchValues.join(',')}
          ON CONFLICT ON CONSTRAINT uc_emission_user_date_activity_qty DO NOTHING
          RETURNING id
        `;
        const { rows } = await query(batchQuery, batchParams);
        inserted = rows.length;
        duplicates = valid.length - inserted;
      } catch (e) {
        // Fallback to individual inserts for resilience (e.g., if constraint doesn't exist)
        console.error('[emissions/bulk] batch insert failed, falling back:', e.message);
        for (const r of valid) {
          const { rowCount } = await query(
            `INSERT INTO emission_activities
               (user_id, org_id, date, activity, quantity, unit, scope, category, factor, co2e, notes, source, logged_at)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,NOW())
             ON CONFLICT ON CONSTRAINT uc_emission_user_date_activity_qty DO NOTHING
             RETURNING id`,
            [
              req.user.id, req.user.org_id || null, r.date, r.activity, r.quantity, r.unit,
              r.scope, r.category, r.factor, r.co2e, r.notes, r.source,
            ]
          ).catch(async (err) => {
            if (err.code === '42703' || err.message.includes('uc_emission_user_date_activity_qty')) {
              return query(
                `INSERT INTO emission_activities
                   (user_id, org_id, date, activity, quantity, unit, scope, category, factor, co2e, notes, source, logged_at)
                 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,NOW())
                 ON CONFLICT DO NOTHING
                 RETURNING id`,
                [
                  req.user.id, req.user.org_id || null, r.date, r.activity, r.quantity, r.unit,
                  r.scope, r.category, r.factor, r.co2e, r.notes, r.source,
                ]
              );
            }
            throw err;
          });
          if (rowCount > 0) inserted++;
          else              duplicates++;
        }
      }
    }

    await query('COMMIT');

    broadcastUpdate(String(req.user.org_id || req.user.id), 'emission_update', {
      action:     'bulk',
      inserted,
      duplicates,
      errSkipped: errSkipped.length,
      total:      records.length,
    });

    if (inserted > 0) {
      createNotification(
        req.user.id, 'EMISSION', '📊 Bulk Emissions Imported',
        `${inserted} record${inserted !== 1 ? 's' : ''} imported · ${duplicates} duplicate${duplicates !== 1 ? 's' : ''} skipped`,
        '/emission-tracking',
        { count: inserted, duplicates }
      ).catch(() => {});
    }

    res.json({
      message:    `Imported ${inserted} of ${valid.length} records`,
      inserted,
      duplicates,
      errSkipped: errSkipped.length,
      errDetails: errSkipped,
      total:      records.length,
    });

    // Invalidate emissions log cache for the org/user
    require('../services/cacheStrategy').invalidate(`emissions:log:${req.user.org_id || req.user.id}`);

  } catch (err) {
    await query('ROLLBACK').catch(() => {});
    dbErr(res, 'Bulk import', err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /api/emissions/activities/:id
// ─────────────────────────────────────────────────────────────────────────────
router.delete('/activities/:id', authenticate, writeLimiter, async (req, res) => {
  const id = safeUUID(req.params.id);
  if (!id) return res.status(400).json({ error: 'Invalid record ID' });

  if (!canAccessEmissions(req, 'delete')) {
    return res.status(403).json({ error: 'Only org owners/admins can delete emissions records' });
  }

  try {
    const scope = ledgerScope(req, 2);
    const { rows } = await query(
      `DELETE FROM emission_activities WHERE id = $1 AND ${scope.clause} RETURNING id`,
      [id, scope.value]
    );
    if (!rows.length) return res.status(404).json({ error: 'Record not found or not in your ledger' });

    broadcastUpdate(String(req.user.org_id || req.user.id), 'emission_update', {
      action: 'delete',
      id:     rows[0].id,
    });

    res.json({ message: 'Deleted', id: rows[0].id });
    
    // Invalidate emissions log cache for the org/user
    require('../services/cacheStrategy').invalidate(`emissions:log:${req.user.org_id || req.user.id}`);
  } catch (err) { dbErr(res, 'Delete activity', err); }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/emissions/bulk-delete
// [FEAT-BULK-DELETE] Deletes multiple records in one request.
// Called by GHGLedger.jsx when user confirms bulk deletion via checkboxes.
// ─────────────────────────────────────────────────────────────────────────────
router.post('/bulk-delete', authenticate, writeLimiter, async (req, res) => {
  const { ids } = req.body;

  if (!canAccessEmissions(req, 'delete')) {
    return res.status(403).json({ error: 'Only org owners/admins can delete emissions records' });
  }

  if (!Array.isArray(ids) || ids.length === 0)
    return res.status(400).json({ error: 'ids must be a non-empty array' });

  if (ids.length > 500)
    return res.status(400).json({ error: 'Maximum 500 records per bulk delete' });

  const cleanIds = ids.map(id => safeUUID(id)).filter(Boolean);
  if (cleanIds.length !== ids.length)
    return res.status(400).json({ error: 'One or more record IDs are invalid' });

  try {
    const scope = ledgerScope(req, 2);
    const { rows } = await query(
      `DELETE FROM emission_activities
       WHERE id = ANY($1::uuid[]) AND ${scope.clause}
       RETURNING id, activity, co2e, scope`,
      [cleanIds, scope.value]
    );

    if (rows.length === 0)
      return res.status(404).json({
        error: 'No matching records found — they may already be deleted or not in your ledger',
      });

    // Broadcast individual delete events so ledger removes each row live
    for (const r of rows) {
      broadcastUpdate(String(req.user.org_id || req.user.id), 'emission_update', {
        action: 'delete',
        id:     r.id,
      });
    }

    // Also broadcast a bulk_delete summary so summary cards refresh
    broadcastUpdate(String(req.user.org_id || req.user.id), 'emission_update', {
      action:      'bulk_delete',
      deleted:     rows.length,
      notFound:    cleanIds.length - rows.length,
      co2eRemoved: rows.reduce((s, r) => s + parseFloat(r.co2e || 0), 0),
    });

    res.json({
      message:     `${rows.length} record${rows.length !== 1 ? 's' : ''} deleted`,
      deleted:     rows.length,
      notFound:    cleanIds.length - rows.length,
      ids:         rows.map(r => r.id),
      co2eRemoved: rows.reduce((s, r) => s + parseFloat(r.co2e || 0), 0),
    });

    // Invalidate emissions log cache for the org/user
    require('../services/cacheStrategy').invalidate(`emissions:log:${req.user.org_id || req.user.id}`);

  } catch (err) {
    dbErr(res, 'Bulk delete', err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/emissions/import — CSV/Excel file import via canonical pipeline
// ─────────────────────────────────────────────────────────────────────────────
router.post('/import', authenticate, requirePlan('growth'), writeLimiter, upload.single('file'), async (req, res) => {
  if (!canAccessEmissions(req, 'write')) {
    return res.status(403).json({ error: 'Your role cannot import emissions — ask an org admin or manager' });
  }

  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded. Use multipart/form-data with field name "file".' });
  }

  const file = req.file;
  const allowedMimes = [
    'text/csv',
    'application/csv',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ];
  
  if (!allowedMimes.includes(file.mimetype)) {
    return res.status(400).json({ error: 'Invalid file type. Only CSV, XLS, and XLSX files are allowed.' });
  }

  const {
    selectedSheets,
    minActivityLikelihood,
    reportingPeriodId,
    idempotencyKey,
    defaultScope,
    metadata
  } = req.body;

  try {
    const adapter = await getFileImportAdapter();
    
    const result = await adapter.processFile({
      fileName: file.originalname,
      fileBuffer: file.buffer,
      mimeType: file.mimetype,
      options: {
        organizationId: req.user.org_id || '00000000-0000-0000-0000-000000000001',
        userId: req.user.id,
        idempotencyKey: idempotencyKey || `file-import-${Date.now()}-${file.originalname}`,
        reportingPeriodId,
        selectedSheets: selectedSheets ? JSON.parse(selectedSheets) : undefined,
        minActivityLikelihood: minActivityLikelihood ? parseInt(minActivityLikelihood) : undefined,
        metadata: {
          ...(metadata ? JSON.parse(metadata) : {}),
          defaultScope: defaultScope ? parseInt(defaultScope) : undefined,
          originalFileName: file.originalname,
          fileSize: file.size,
          mimeType: file.mimetype
        }
      }
    });

    // Broadcast update
    broadcastUpdate(String(req.user.org_id || req.user.id), 'emission_update', {
      action: 'file_import',
      jobId: result.jobId,
      totalRows: result.totalRows,
      successfulRows: result.successfulRows,
      failedRows: result.failedRows,
      warningRows: result.warningRows
    });

    // Notify
    if (result.successfulRows > 0) {
      createNotification(
        req.user.id, 'EMISSION', '📁 File Import Completed',
        `${result.successfulRows} emissions imported from ${file.originalname}`,
        '/emission-tracking',
        { fileName: file.originalname, imported: result.successfulRows, failed: result.failedRows }
      ).catch(() => {});
    }

    res.status(201).json({
      message: `File import completed: ${result.successfulRows} imported, ${result.failedRows} failed, ${result.warningRows} warnings`,
      job: result.ingestionJob,
      summary: {
        totalRows: result.totalRows,
        successfulRows: result.successfulRows,
        failedRows: result.failedRows,
        warningRows: result.warningRows
      },
      sheets: result.ingestionJob.sheets,
      results: result.results.map(r => ({
        row: r.rowNumber,
        sheet: r.sheetName,
        status: r.status,
        activity: r.activityCandidates[0]?.activityType,
        quantity: r.mappedData.quantity,
        unit: r.mappedData.unit,
        date: r.mappedData.activityDate,
        errors: r.errors,
        warnings: r.warnings
      }))
    });

    require('../services/cacheStrategy').invalidate(`emissions:log:${req.user.org_id || req.user.id}`);
    
  } catch (err) {
    dbErr(res, 'File import', err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/emissions/import/preview — Preview file before import
// ─────────────────────────────────────────────────────────────────────────────
router.post('/import/preview', authenticate, upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded.' });
  }

  const file = req.file;
  const allowedMimes = [
    'text/csv',
    'application/csv',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ];
  
  if (!allowedMimes.includes(file.mimetype)) {
    return res.status(400).json({ error: 'Invalid file type.' });
  }

  try {
    const adapter = await getFileImportAdapter();
    
    // Just discover sheets and show preview
    const discoveries = await adapter['discoverSheets'](file.buffer, file.mimetype, {
      minActivityLikelihood: 15
    });

    // Parse first selected sheet to show column mapping preview
    const previewSheet = discoveries.find(d => d.isSelected) || discoveries[0];
    let preview = null;
    
    if (previewSheet && previewSheet.rowCount > 0) {
      let sheets;
      if (file.mimetype.includes('excel')) {
        const { parseExcel } = require('../src/services/ingestion/file/excelParser');
        sheets = parseExcel(file.buffer);
      } else {
        const { parseCSV } = require('../src/services/ingestion/file/csvParser');
        sheets = parseCSV(file.buffer);
      }
      
      const sheet = sheets.find(s => s.sheetName === previewSheet.sheetName);
      if (sheet) {
        const { mapColumns } = require('../src/services/ingestion/file/columnMapper');
        const mappings = mapColumns(sheet.headers, sheet.sampleRows);
        
        preview = {
          sheetName: previewSheet.sheetName,
          headers: sheet.headers,
          sampleRows: sheet.sampleRows,
          columnMappings: mappings.map(m => ({
            sourceColumn: m.sourceColumn,
            targetField: m.targetField,
            confidence: m.confidence,
            method: m.method,
            warnings: m.warnings
          }))
        };
      }
    }

    res.json({
      fileName: file.originalname,
      fileSize: file.size,
      mimeType: file.mimetype,
      sheets: discoveries,
      ranking: adapter.getSheetRanking(discoveries),
      preview
    });
    
  } catch (err) {
    dbErr(res, 'File preview', err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/emissions/summary
// ─────────────────────────────────────────────────────────────────────────────
router.get('/summary', authenticate, async (req, res) => {
  if (!canAccessEmissions(req, 'read')) {
    return res.status(403).json({ error: 'Your role does not have access to emissions data' });
  }

  const year = safeYear(req.query.year) ?? new Date().getFullYear();
  const scope = ledgerScope(req, 1); // $1 = org_id or user_id depending on account type

  try {
    const summary = await getEmissionsSummary(req, year, scope);
    
    res.json(summary);
  } catch (err) { dbErr(res, 'Emission summary', err); }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/emissions/profile
// ─────────────────────────────────────────────────────────────────────────────
router.get('/profile', authenticate, async (req, res) => {
  try {
    const { rows } = await query(`SELECT * FROM emission_profiles WHERE user_id=$1`, [req.user.id]);
    if (rows[0]) return res.json({ profile: rows[0] });

    // No emission_profiles row saved yet — for business accounts, synthesize
    // a default from the company details captured at signup so the Company
    // Profile tab (and BRSR/report generation) isn't blank on day one. This
    // is NOT persisted until the person explicitly saves the profile.
    if (req.user.is_company_account && req.user.company_name) {
      return res.json({
        profile: {
          user_id:        req.user.id,
          company_name:   req.user.company_name,
          industry:       req.user.industry_sector || null,
          company_cin:    req.user.company_cin     || null,
          company_gstin:  req.user.company_gstin   || null,
          company_pan:    req.user.company_pan     || null,
          company_type:   req.user.company_type    || null,
          revenue_cr:     null,
          employees:      null,
          floor_sqft:     null,
          base_year:      null,
          net_zero_year:  null,
          net_zero_target_co2e: null,
          reporting_year: new Date().getFullYear(),
          is_default:     true, // frontend hint — not yet saved
        },
      });
    }

    res.json({ profile: null });
  } catch (err) { dbErr(res, 'Fetch profile', err); }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/emissions/profile
// ─────────────────────────────────────────────────────────────────────────────
router.post('/profile', authenticate, writeLimiter, async (req, res) => {
  const {
    companyName, industry, revenueCr, employees, floorSqft,
    netZeroYear, netZeroTargetCo2e, reportingYear,
    companyCin, companyGstin, companyPan, companyType, baseYear,
  } = req.body;

  const cin   = String(companyCin   || '').toUpperCase().trim();
  const gstin = String(companyGstin || '').toUpperCase().trim();
  const pan   = String(companyPan   || '').toUpperCase().trim();

  if (cin   && !/^[A-Z]{1}[0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9A-Z]{6}$/.test(cin))
    return res.status(400).json({ error: 'Invalid CIN format' });
  if (gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(gstin))
    return res.status(400).json({ error: 'Invalid GSTIN format' });
  if (pan   && !/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/.test(pan))
    return res.status(400).json({ error: 'Invalid PAN format' });

  const VALID_INDUSTRIES = ['Manufacturing','IT/Software','Finance','Healthcare','Retail','Logistics','Construction','Energy','Agriculture','Education','Other'];

  try {
    const { rows } = await query(
      `INSERT INTO emission_profiles
         (user_id,company_name,industry,revenue_cr,employees,floor_sqft,
          net_zero_year,net_zero_target_co2e,reporting_year,
          company_cin,company_gstin,company_pan,company_type,base_year,updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         company_name=EXCLUDED.company_name, industry=EXCLUDED.industry,
         revenue_cr=EXCLUDED.revenue_cr, employees=EXCLUDED.employees,
         floor_sqft=EXCLUDED.floor_sqft, net_zero_year=EXCLUDED.net_zero_year,
         net_zero_target_co2e=EXCLUDED.net_zero_target_co2e,
         reporting_year=EXCLUDED.reporting_year,
         company_cin=EXCLUDED.company_cin, company_gstin=EXCLUDED.company_gstin,
         company_pan=EXCLUDED.company_pan, company_type=EXCLUDED.company_type,
         base_year=EXCLUDED.base_year, updated_at=NOW()
       RETURNING *`,
      [
        req.user.id,
        sanitiseText(companyName, 200)   || null,
        VALID_INDUSTRIES.includes(industry) ? industry : null,
        safeFloat(revenueCr,        0, 100_000_000)  ?? 0,
        safeInt(employees,          0,  10_000_000)  ?? 0,
        safeInt(floorSqft,          0, 1_000_000_000) ?? 0,
        safeInt(netZeroYear,     2024, 2100)          ?? 2050,
        safeFloat(netZeroTargetCo2e, 0, 1e9)         ?? 0,
        safeYear(reportingYear)                       ?? new Date().getFullYear(),
        cin   || null,
        gstin || null,
        pan   || null,
        sanitiseText(companyType, 100) || null,
        safeYear(baseYear)             ?? 2024,
      ]
    );
    res.json({ message: 'Profile saved', profile: rows[0] });
    
    // Invalidate emissions profile cache
    require('../services/cacheStrategy').invalidate(`emissions:profile:${req.user.id}`);
  } catch (err) { dbErr(res, 'Save profile', err); }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/emissions/ledger/export — Export GHG Ledger as CSV/Excel
// ─────────────────────────────────────────────────────────────────────────────
router.get('/ledger/export', authenticate, async (req, res) => {
  const { format = 'csv', startDate, endDate, facilityId, scope, includeReconciliation } = req.query;
  
  if (!canAccessEmissions(req, 'read')) {
    return res.status(403).json({ error: 'Your role does not have access to emissions data' });
  }

  try {
    const scopeFilter = scope ? `AND gl.ghg_scope = ${parseInt(scope)}` : '';
    const facilityFilter = facilityId ? `AND gl.facility_id = '${facilityId}'` : '';
    const orgId = req.user.org_id || req.user.id;
    
    let dateFilter = '';
    if (startDate) dateFilter += ` AND gl.activity_date >= '${startDate}'`;
    if (endDate) dateFilter += ` AND gl.activity_date <= '${endDate}'`;

    const { rows } = await query(`
      SELECT 
        gl.ledger_id as "ledgerId",
        gl.calculation_id as "calculationId",
        gl.activity_date as "activityDate",
        gl.ghg_scope as "scope",
        gl.scope_3_category as "scope3Category",
        gl.canonical_activity_type as "activityType",
        gl.emission_category as "emissionCategory",
        gl.geography,
        gl.original_quantity as "originalQuantity",
        gl.original_unit as "originalUnit",
        gl.normalized_quantity as "normalizedQuantity",
        gl.normalized_unit as "normalizedUnit",
        gl.unit_conversion as "unitConversion",
        gl.factor_code as "factorCode",
        gl.factor_version_id as "factorVersionId",
        gl.factor_value as "factorValue",
        gl.factor_unit_numerator as "factorUnitNumerator",
        gl.factor_unit_denominator as "factorUnitDenominator",
        gl.factor_geography as "factorGeography",
        gl.factor_methodology as "factorMethodology",
        gl.factor_effective_from as "factorEffectiveFrom",
        gl.factor_source as "factorSource",
        gl.factor_gwp_basis as "factorGwpBasis",
        gl.factor_uncertainty_pct as "factorUncertaintyPct",
        gl.calculation_method as "calculationMethod",
        gl.engine_version as "engineVersion",
        gl.formula_id as "formulaId",
        gl.formula_version as "formulaVersion",
        gl.co2e,
        gl.ghg_gas as "ghgGas",
        gl.co2e_basis as "co2eBasis",
        gl.uncertainty_pct as "uncertaintyPct",
        gl.gas_breakdown as "gasBreakdown",
        gl.allocation_method as "allocationMethod",
        gl.allocation_factor as "allocationFactor",
        gl.allocation_basis as "allocationBasis",
        gl.calculation_hash as "calculationHash",
        gl.input_hash as "inputHash",
        gl.provenance_hash as "provenanceHash",
        gl.calculation_details as "calculationDetails",
        gl.state,
        gl.posted_at as "postedAt",
        gl.posted_by as "postedBy",
        f.name as "facilityName",
        f.code as "facilityCode"
      FROM ghg_ledger gl
      LEFT JOIN facilities f ON f.facility_id = gl.facility_id
      WHERE gl.organization_id = $1
        ${scopeFilter}
        ${facilityFilter}
        ${dateFilter}
        AND gl.state = 'POSTED'
      ORDER BY gl.activity_date DESC, gl.posted_at DESC
    `, [orgId]);

    if (format === 'excel') {
      // Generate Excel using xlsx
      const XLSX = require('xlsx');
      
      // Main ledger sheet
      const ledgerData = rows.map(r => ({
        'Ledger ID': r.ledgerId,
        'Calculation ID': r.calculationId,
        'Activity Date': r.activityDate,
        'Scope': r.scope,
        'Scope 3 Category': r.scope3Category || '',
        'Activity Type': r.activityType,
        'Emission Category': r.emissionCategory,
        'Geography': r.geography || '',
        'Facility': r.facilityName || '',
        'Facility Code': r.facilityCode || '',
        'Original Quantity': r.originalQuantity,
        'Original Unit': r.originalUnit,
        'Normalized Quantity': r.normalizedQuantity,
        'Normalized Unit': r.normalizedUnit,
        'Factor Code': r.factorCode,
        'Factor Version ID': r.factorVersionId || '',
        'Factor Value': r.factorValue,
        'Factor Unit Numerator': r.factorUnitNumerator,
        'Factor Unit Denominator': r.factorUnitDenominator,
        'Factor Geography': r.factorGeography,
        'Factor Methodology': r.factorMethodology,
        'Factor Effective From': r.factorEffectiveFrom,
        'Factor Source': r.factorSource,
        'Factor GWP Basis': r.factorGwpBasis || 'GWP100',
        'Factor Uncertainty %': r.factorUncertaintyPct || '',
        'Calculation Method': r.calculationMethod,
        'Engine Version': r.engineVersion,
        'Formula ID': r.formulaId || '',
        'Formula Version': r.formulaVersion || '',
        'CO2e (tCO2e)': r.co2e,
        'GHG Gas': r.ghgGas,
        'CO2e Basis': r.co2eBasis,
        'Uncertainty %': r.uncertaintyPct || '',
        'Calculation Hash': r.calculationHash,
        'Input Hash': r.inputHash,
        'State': r.state,
        'Posted At': r.postedAt,
        'Posted By': r.postedBy || ''
      }));

      const wb = XLSX.utils.book_new();
      const ws = XLSX.utils.json_to_sheet(ledgerData);
      XLSX.utils.book_append_sheet(wb, ws, 'GHG Ledger');

      // Add reconciliation sheet if requested
      if (includeReconciliation === 'true') {
        const { reconcileFacilityElectricityAndDG } = require('../src/services/reconciliationService');
        // Get unique facilities from the data
        const facilities = [...new Set(rows.filter(r => r.facilityName).map(r => r.facilityId))];
        
        for (const facId of facilities) {
          try {
            const recon = await reconcileFacilityElectricityAndDG(facId, startDate || '2020-01-01', endDate || new Date().toISOString().split('T')[0], orgId);
            const reconData = recon.reconciliationItems.map(item => ({
              'Facility': facId,
              'Type': item.type,
              'Severity': item.severity,
              'Title': item.title,
              'Description': item.description,
              'Variance %': item.variancePct || '',
              'Suggested Resolution': item.suggestedResolution
            }));
            const wsRecon = XLSX.utils.json_to_sheet(reconData);
            XLSX.utils.book_append_sheet(wb, wsRecon, `Reconciliation_${facId.substring(0, 8)}`);
          } catch (e) {
            console.warn('Reconciliation failed for facility:', facId, e.message);
          }
        }
      }

      const excelBuffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
      
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="ghg-ledger-${new Date().toISOString().split('T')[0]}.xlsx"`);
      res.setHeader('Content-Length', excelBuffer.length);
      return res.send(excelBuffer);
    } else {
      // CSV format
      const headers = [
        'Ledger ID', 'Calculation ID', 'Activity Date', 'Scope', 'Scope 3 Category',
        'Activity Type', 'Emission Category', 'Geography', 'Facility', 'Facility Code',
        'Original Quantity', 'Original Unit', 'Normalized Quantity', 'Normalized Unit',
        'Factor Code', 'Factor Version ID', 'Factor Value', 'Factor Unit Numerator',
        'Factor Unit Denominator', 'Factor Geography', 'Factor Methodology',
        'Factor Effective From', 'Factor Source', 'Factor GWP Basis', 'Factor Uncertainty %',
        'Calculation Method', 'Engine Version', 'Formula ID', 'Formula Version',
        'CO2e (tCO2e)', 'GHG Gas', 'CO2e Basis', 'Uncertainty %',
        'Calculation Hash', 'Input Hash', 'State', 'Posted At', 'Posted By'
      ];

      const csvRows = [headers.join(',')];
      
      for (const r of rows) {
        const row = [
          r.ledgerId, r.calculationId, r.activityDate, r.scope, r.scope3Category || '',
          r.activityType, r.emissionCategory, r.geography || '', r.facilityName || '', r.facilityCode || '',
          r.originalQuantity, r.originalUnit, r.normalizedQuantity, r.normalizedUnit,
          r.factorCode, r.factorVersionId || '', r.factorValue, r.factorUnitNumerator,
          r.factorUnitDenominator, r.factorGeography, r.factorMethodology,
          r.factorEffectiveFrom, r.factorSource, r.factorGwpBasis || 'GWP100', r.factorUncertaintyPct || '',
          r.calculationMethod, r.engineVersion, r.formulaId || '', r.formulaVersion || '',
          r.co2e, r.ghgGas, r.co2eBasis, r.uncertaintyPct || '',
          r.calculationHash, r.inputHash, r.state, r.postedAt, r.postedBy || ''
        ];
        csvRows.push(row.map(v => `"${String(v).replace(/"/g, '""')}"`).join(','));
      }

      const csvContent = csvRows.join('\n');
      
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="ghg-ledger-${new Date().toISOString().split('T')[0]}.csv"`);
      res.setHeader('Content-Length', Buffer.byteLength(csvContent));
      return res.send(csvContent);
    }
  } catch (err) { dbErr(res, 'Export ledger', err); }
});

module.exports = router;