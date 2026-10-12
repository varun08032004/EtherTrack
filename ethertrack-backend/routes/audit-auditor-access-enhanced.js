// routes/audit-auditor-access-enhanced.js
// ── Enhanced Auditor Read-Only API with Evidence Navigation & Export
// Adds: drill-down to ledger, factor provenance, evidence packages, comments

'use strict';

const router  = require('express').Router();
const crypto  = require('crypto');
const { safeQuery: query } = require('../db/pool');
const { authenticateAuditor } = require('./audit-auditor-access');

const { safeQuery } = require('../db/pool');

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

const dbErr = (res, context = 'Operation', err = null) => {
  if (err) console.error(`[AuditorAccessEnhanced] ${context} error:`, err.message);
  if (process.env.NODE_ENV !== 'production') {
    return res.status(500).json({ error: `${context} failed` });
  }
  return res.status(500).json({ error: 'An error occurred. Please try again.' });
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/audit/ledger-drilldown/:calculationId
// Drill down from a reported metric to the GHG ledger entries and source evidence
// ─────────────────────────────────────────────────────────────────────────────
router.get('/ledger-drilldown/:calculationId', authenticateAuditor, async (req, res) => {
  const { orgUserId, reportingYear } = req.auditorContext;
  const calculationId = req.params.calculationId;

  // Validate UUID
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(calculationId)) {
    return res.status(400).json({ error: 'Invalid calculation ID' });
  }

  try {
    // First, verify the calculation belongs to the org and year
    const { rows: calcRows } = await query(
      `SELECT ec.*, gl.ledger_id
       FROM emission_calculations ec
       LEFT JOIN ghg_ledger gl ON gl.calculation_id = ec.calculation_id
       WHERE ec.calculation_id = $1 AND ec.org_id = (
         SELECT scope_id FROM auditor_access_tokens WHERE token_hash = $2
       ) AND EXTRACT(YEAR FROM ec.date) = $3`,
      [req.params.calculationId, req.auditorContext.tokenId, req.auditorContext.reportingYear]
    );

    if (!calcRows.length) {
      return res.status(404).json({ error: 'Calculation not found or outside token scope' });
    }

    const calc = calcRows[0];

    // Get ledger entries for this calculation
    const { rows: ledgerRows } = await query(
      `SELECT *
       FROM ghg_ledger
       WHERE calculation_id = $1`,
      [calculationId]
    );

    // Get source document references
    const { rows: sourceRows } = await query(
      `SELECT *
       FROM file_ingestion_row_results
       WHERE calculation_id = $1`,
      [calculationId]
    ).catch(() => ({ rows: [] }));

    // Get emission activity linked to this calculation
    const { rows: activityRows } = await query(
      `SELECT *
       FROM emission_activities
       WHERE calculation_id = $1`,
      [calculationId]
    ).catch(() => ({ rows: [] }));

    res.json({
      calculation: {
        calculationId: calc.calculation_id,
        idempotencyKey: calc.idempotency_key,
        activityType: calc.category_code,
        date: calc.date,
        quantity: calc.quantity,
        unit: calc.unit,
        factorCode: calc.factor_code,
        factorValue: calc.factor_value,
        co2e: calc.co2e,
        ghgScope: calc.ghg_scope,
        methodologyTemplate: calc.methodology_template,
        methodologyVersionId: calc.methodology_version_id,
        engineVersion: calc.engine_version,
        formulaId: calc.formula_id,
        formulaVersion: calc.formula_version,
        calculationHash: calc.calculation_hash,
        inputHash: calc.input_hash,
        status: calc.status,
        createdAt: calc.created_at,
      },
      ledger: ledgerRows.map(l => ({
        ledgerId: l.ledger_id,
        postedAt: l.posted_at,
        sourceType: l.source_type,
        sourceJobId: l.source_job_id,
        sourceRowNumber: l.source_row_number,
        activityDate: l.activity_date,
        ghgScope: l.ghg_scope,
        canonicalActivityType: l.canonical_activity_type,
        emissionCategory: l.emission_category,
        geography: l.geography,
        originalQuantity: l.original_quantity,
        originalUnit: l.original_unit,
        normalizedQuantity: l.normalized_quantity,
        normalizedUnit: l.normalized_unit,
        unitConversion: l.unit_conversion,
        factorId: l.factor_id,
        factorVersionId: l.factor_version_id,
        factorCode: l.factor_code,
        factorValue: l.factor_value,
        factorUnitNumerator: l.factor_unit_numerator,
        factorUnitDenominator: l.factor_unit_denominator,
        factorGeography: l.factor_geography,
        factorMethodology: l.factor_methodology,
        factorEffectiveFrom: l.factor_effective_from,
        factorSource: l.factor_source,
        factorGwpBasis: l.factor_gwp_basis,
        factorUncertaintyPct: l.factor_uncertainty_pct,
        calculationMethod: l.calculation_method,
        engineVersion: l.engine_version,
        formulaId: l.formula_id,
        formulaVersion: l.formula_version,
        co2e: l.co2e,
        ghgGas: l.ghg_gas,
        co2eBasis: l.co2e_basis,
        uncertaintyPct: l.uncertainty_pct,
        gasBreakdown: l.gas_breakdown,
        allocationMethod: l.allocation_method,
        allocationFactor: l.allocation_factor,
        allocationBasis: l.allocation_basis,
        calculationHash: l.calculation_hash,
        inputHash: l.input_hash,
        provenanceHash: l.provenance_hash,
        calculationDetails: l.calculation_details,
        state: l.state,
      })),
      sourceDocuments: sourceRows,
      emissionActivities: activityRows,
    });
  } catch (err) {
    dbErr(res, 'Auditor ledger drilldown', err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/audit/factor-provenance/:factorVersionId
// Get full provenance for a specific factor version
// ─────────────────────────────────────────────────────────────────────────────
router.get('/factor-provenance/:factorVersionId', authenticateAuditor, async (req, res) => {
  const factorVersionId = req.params.factorVersionId;

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(factorVersionId)) {
    return res.status(400).json({ error: 'Invalid factor version ID' });
  }

  try {
    const { rows } = await query(
      `SELECT 
         ef.factor_id, ef.factor_code, ef.name, ef.description,
         ef.category, ef.sub_category,
         ef.factor_value, ef.unit_numerator, ef.unit_denominator,
         ef.ghg_scope, ef.geography, ef.region, ef.sector,
         ef.source, ef.source_version, ef.source_document_url,
         ef.effective_from, ef.effective_to,
         ef.uncertainty_pct, ef.quality_rating,
         ef.is_active, ef.is_custom,
         efv.version_id, efv.factor_value as version_factor_value,
         efv.unit_numerator as version_unit_numerator,
         efv.unit_denominator as version_unit_denominator,
         efv.effective_from as version_effective_from,
         efv.effective_to as version_effective_to,
         efv.change_reason,
         mt.template_code as methodology_code,
         mt.version as methodology_version,
         mt.standard_body
       FROM emission_factors ef
       JOIN emission_factor_versions efv ON ef.factor_id = efv.factor_id
       LEFT JOIN activity_categories ac ON ac.suggested_factor_id = ef.factor_id
       LEFT JOIN methodology_templates mt ON mt.template_id = ac.template_id
       WHERE efv.version_id = $1`,
      [factorVersionId]
    );

    if (!rows.length) {
      return res.status(404).json({ error: 'Factor version not found' });
    }

    res.json({ factorProvenance: rows[0] });
  } catch (err) {
    dbErr(res, 'Factor provenance fetch', err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/audit/source-document/:documentId
// Get source document metadata and extraction details
// ─────────────────────────────────────────────────────────────────────────────
router.get('/source-document/:documentId', authenticateAuditor, async (req, res) => {
  const documentId = req.params.documentId;

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(documentId)) {
    return res.status(400).json({ error: 'Invalid document ID' });
  }

  try {
    // Get file ingestion job
    const { rows: jobRows } = await query(
      `SELECT *
       FROM file_ingestion_jobs
       WHERE job_id = $1`,
      [documentId]
    );

    if (!jobRows.length) {
      // Check if it's a row result ID
      const { rows: rowRows } = await query(
        `SELECT *
         FROM file_ingestion_row_results
         WHERE row_id = $1`,
        [documentId]
      );

      if (!rowRows.length) {
        return res.status(404).json({ error: 'Document not found' });
      }

      return res.json({ rowResult: rowRows[0] });
    }

    const job = jobRows[0];

    // Get row results for this job
    const { rows: rowResults } = await query(
      `SELECT *
       FROM file_ingestion_row_results
       WHERE job_id = $1
       ORDER BY row_number`,
      [documentId]
    );

    res.json({
      job: {
        jobId: job.job_id,
        fileName: job.file_name,
        fileHash: job.file_hash,
        fileSize: job.file_size,
        mimeType: job.mime_type,
        sourceType: job.source_type,
        status: job.status,
        totalRows: job.total_rows,
        successfulRows: job.successful_rows,
        failedRows: job.failed_rows,
        warningRows: job.warning_rows,
        createdAt: job.created_at,
        completedAt: job.completed_at,
      },
      rows: rowResults,
    });
  } catch (err) {
    dbErr(res, 'Source document fetch', err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/audit/comments
// Add auditor comment/finding that does NOT alter authoritative calculations
// ─────────────────────────────────────────────────────────────────────────────
router.post('/comments', authenticateAuditor, async (req, res) => {
  const { targetType, targetId, comment, severity, findingType } = req.body;

  if (!targetType || !targetId || !comment) {
    return res.status(400).json({ error: 'targetType, targetId, and comment are required' });
  }

  const validTargetTypes = ['calculation', 'ledger_entry', 'factor_version', 'source_document', 'emission_activity'];
  if (!validTargetTypes.includes(targetType)) {
    return res.status(400).json({ error: 'Invalid targetType' });
  }

  const validSeverities = ['info', 'minor', 'major', 'critical'];
  if (severity && !validSeverities.includes(severity)) {
    return res.status(400).json({ error: 'Invalid severity' });
  }

  const validFindingTypes = ['observation', 'recommendation', 'non_conformance', 'opportunity_for_improvement', 'question'];
  if (findingType && !validFindingTypes.includes(findingType)) {
    return res.status(400).json({ error: 'Invalid findingType' });
  }

  const commentText = sanitiseText(comment, 2000);

  try {
    const { rows } = await query(
      `INSERT INTO auditor_comments
         (target_type, target_id, auditor_email, auditor_firm, comment,
          severity, finding_type, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
       RETURNING id, created_at`,
      [
        targetType,
        targetId,
        req.auditorContext.auditorEmail,
        req.auditorContext.auditorFirm || null,
        commentText,
        severity || 'info',
        findingType || 'observation',
      ]
    );

    // Log the comment creation
    await query(
      `INSERT INTO auditor_comment_log
         (comment_id, target_type, target_id, auditor_email, action, created_at)
       VALUES ($1, $2, $3, $4, 'created', NOW())`,
      [rows[0].id, targetType, targetId, req.auditorContext.auditorEmail]
    ).catch(() => {});

    res.status(201).json({
      message: 'Comment added successfully',
      commentId: rows[0].id,
      createdAt: rows[0].created_at,
    });
  } catch (err) {
    dbErr(res, 'Add auditor comment', err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/audit/comments/:targetType/:targetId
// Get all comments for a target
// ─────────────────────────────────────────────────────────────────────────────
router.get('/comments/:targetType/:targetId', authenticateAuditor, async (req, res) => {
  const { targetType, targetId } = req.params;

  const validTargetTypes = ['calculation', 'ledger_entry', 'factor_version', 'source_document', 'emission_activity'];
  if (!['calculation', 'ledger_entry', 'factor_version', 'source_document', 'emission_activity'].includes(targetType)) {
    return res.status(400).json({ error: 'Invalid targetType' });
  }

  try {
    const { rows } = await query(
      `SELECT 
         c.id, c.target_type, c.target_id, c.auditor_email, c.auditor_firm,
         c.comment, c.severity, c.finding_type, c.created_at,
         cl.action, cl.created_at as log_created_at
       FROM auditor_comments c
       LEFT JOIN auditor_comment_log cl ON cl.comment_id = c.id
       WHERE c.target_type = $1 AND c.target_id = $2
       ORDER BY c.created_at DESC`,
      [targetType, targetId]
    );

    res.json({ comments: rows });
  } catch (err) {
    dbErr(res, 'Fetch auditor comments', err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/audit/evidence-package
// Export a comprehensive evidence package for the reporting period
// Includes: ledger entries, calculations, source docs, factor versions, comments
// ─────────────────────────────────────────────────────────────────────────────
router.get('/evidence-package', authenticateAuditor, async (req, res) => {
  const { orgUserId, reportingYear, tokenId } = req.auditorContext;
  const format = req.query.format || 'json'; // 'json' or 'zip'

  try {
    // Get all ledger entries for the period
    const { rows: ledgerRows } = await query(
      `SELECT * FROM ghg_ledger
       WHERE organization_id = $1
         AND EXTRACT(YEAR FROM activity_date) = $2
         AND state = 'POSTED'
       ORDER BY activity_date ASC`,
      [orgUserId, reportingYear]
    );

    // Get all calculations for the period
    const { rows: calcRows } = await query(
      `SELECT ec.*, gl.ledger_id
       FROM emission_calculations ec
       LEFT JOIN ghg_ledger gl ON gl.calculation_id = ec.calculation_id
       WHERE ec.org_id = $1
         AND EXTRACT(YEAR FROM ec.date) = $2
         AND ec.status = 'SUCCESS'
       ORDER BY ec.date ASC`,
      [orgUserId, reportingYear]
    );

    // Get factor versions used
    const { rows: factorRows } = await query(
      `SELECT DISTINCT efv.version_id, efv.factor_value, efv.unit_numerator, efv.unit_denominator,
              efv.effective_from, efv.effective_to, efv.change_reason,
              ef.factor_code, ef.name, ef.category, ef.sub_category,
              ef.geography, ef.source, ef.source_version, ef.uncertainty_pct, ef.quality_rating
       FROM emission_calculations ec
       JOIN ghg_ledger gl ON gl.calculation_id = ec.calculation_id
       JOIN emission_factor_versions efv ON efv.version_id = gl.factor_version_id
       JOIN emission_factors ef ON ef.factor_id = efv.factor_id
       WHERE ec.org_id = $1 AND EXTRACT(YEAR FROM ec.date) = $2
         AND ec.status = 'SUCCESS' AND gl.state = 'POSTED'`,
      [orgUserId, reportingYear]
    );

    // Get source documents
    const { rows: jobRows } = await query(
      `SELECT * FROM file_ingestion_jobs
       WHERE organization_id = $1
       ORDER BY created_at DESC
       LIMIT 100`,
      [orgUserId]
    );

    // Get auditor comments
    const { rows: commentRows } = await query(
      `SELECT * FROM auditor_comments
       WHERE target_id IN (
         SELECT calculation_id FROM emission_calculations WHERE org_id = $1 AND EXTRACT(YEAR FROM date) = $2
         UNION
         SELECT ledger_id FROM ghg_ledger WHERE organization_id = $1 AND EXTRACT(YEAR FROM activity_date) = $2
         UNION
         SELECT version_id FROM emission_factor_versions efv
         JOIN ghg_ledger gl ON gl.factor_version_id = efv.version_id
         WHERE gl.organization_id = $1 AND EXTRACT(YEAR FROM gl.activity_date) = $2
       )
       ORDER BY created_at DESC`,
      [orgUserId, reportingYear]
    ).catch(() => ({ rows: [] }));

    // Get approval/audit trail
    const { rows: auditRows } = await query(
      `SELECT al.id, al.record_id, al.action, al.from_state, al.to_state,
              al.comment, al.created_at, u.email AS actor_email
       FROM emission_audit_log al
       JOIN emission_activities ea ON ea.id = al.record_id
       LEFT JOIN users u ON u.id = al.user_id
       WHERE ea.user_id = $1 AND EXTRACT(YEAR FROM ea.date) = $2
       ORDER BY al.created_at ASC`,
      [orgUserId, reportingYear]
    ).catch(() => ({ rows: [] }));

    // Get adjustments
    const { rows: adjRows } = await query(
      `SELECT adj.id, adj.record_id, adj.field, adj.old_val, adj.new_val,
              adj.reason, adj.created_at, u.email AS adjusted_by_email
       FROM emission_adjustments adj
       JOIN emission_activities ea ON ea.id = adj.record_id
       LEFT JOIN users u ON u.id = adj.adjusted_by
       WHERE ea.user_id = $1 AND EXTRACT(YEAR FROM ea.date) = $2
       ORDER BY adj.created_at ASC`,
      [orgUserId, reportingYear]
    ).catch(() => ({ rows: [] }));

    // Build evidence package
    const evidencePackage = {
      metadata: {
        generatedAt: new Date().toISOString(),
        generatedBy: req.auditorContext.auditorEmail,
        auditorFirm: req.auditorContext.auditorFirm,
        reportingYear,
        packageType: req.auditorContext.package,
        tokenId: req.auditorContext.tokenId,
        recordCounts: {
          ledgerEntries: ledgerRows.length,
          calculations: calcRows.length,
          factorVersions: factorRows.length,
          sourceDocuments: jobRows.length,
          comments: commentRows.length,
          auditLogEntries: auditRows.length,
          adjustments: adjRows.length,
        },
      },
      ledger: ledgerRows,
      calculations: calcRows,
      factorVersions: factorRows,
      sourceDocuments: jobRows,
      auditorComments: commentRows,
      auditTrail: auditRows,
      adjustments: adjRows,
      reconciliation: {
        ledgerVsCalculations: {
          ledgerCount: ledgerRows.length,
          calculationCount: calcRows.length,
          match: ledgerRows.length === calcRows.length,
        },
      },
    };

    if (format === 'zip') {
      // For ZIP format, we'd use a library like archiver
      // For now, return JSON with a note
      return res.json({
        ...evidencePackage,
        note: 'ZIP format not yet implemented - returning JSON. Use format=json for full data.',
      });
    }

    res.json(evidencePackage);
  } catch (err) {
    dbErr(res, 'Evidence package generation', err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/audit/reconciliation-summary
// Get reconciliation summary for the reporting period
// ─────────────────────────────────────────────────────────────────────────────
router.get('/reconciliation-summary', authenticateAuditor, async (req, res) => {
  const { orgUserId, reportingYear } = req.auditorContext;

  try {
    const { rows } = await query(
      `SELECT 
         (SELECT COUNT(*) FROM emission_calculations ec WHERE ec.org_id = $1 AND EXTRACT(YEAR FROM ec.date) = $2 AND ec.status = 'SUCCESS') as calculations_total,
         (SELECT COUNT(*) FROM ghg_ledger gl WHERE gl.organization_id = $1 AND EXTRACT(YEAR FROM gl.activity_date) = $2 AND gl.state = 'POSTED') as ledger_entries_total,
         (SELECT COUNT(*) FROM emission_calculations ec WHERE ec.org_id = $1 AND EXTRACT(YEAR FROM ec.date) = $2 AND ec.status = 'SUCCESS' AND NOT EXISTS (SELECT 1 FROM ghg_ledger gl WHERE gl.calculation_id = ec.calculation_id AND gl.state = 'POSTED')) as unposted_calculations,
         (SELECT COUNT(*) FROM ghg_ledger gl WHERE gl.organization_id = $1 AND EXTRACT(YEAR FROM gl.activity_date) = $2 AND gl.state = 'POSTED' AND NOT EXISTS (SELECT 1 FROM emission_calculations ec WHERE ec.calculation_id = gl.calculation_id AND ec.status = 'SUCCESS')) as orphaned_ledger_entries,
         (SELECT COUNT(*) FROM ghg_ledger WHERE state = 'POSTED' AND organization_id = $1 AND EXTRACT(YEAR FROM activity_date) = $2) - (SELECT COUNT(DISTINCT calculation_id) FROM ghg_ledger WHERE state = 'POSTED' AND organization_id = $1 AND EXTRACT(YEAR FROM activity_date) = $2) as duplicate_ledger_entries,
         (SELECT COUNT(*) FROM emission_calculations ec JOIN ghg_ledger gl ON gl.calculation_id = ec.calculation_id AND gl.state = 'POSTED' WHERE ec.org_id = $1 AND EXTRACT(YEAR FROM ec.date) = $2 AND ec.co2e IS DISTINCT FROM gl.co2e) as amount_mismatches,
         (SELECT COUNT(*) FROM emission_calculations ec JOIN ghg_ledger gl ON gl.calculation_id = ec.calculation_id AND gl.state = 'POSTED' WHERE ec.org_id = $1 AND EXTRACT(YEAR FROM ec.date) = $2 AND ec.factor_version_id IS DISTINCT FROM gl.factor_version_id) as factor_version_mismatches`,
      [orgUserId, req.auditorContext.reportingYear]
    );

    res.json({ reconciliation: rows[0] });
  } catch (err) {
    dbErr(res, 'Reconciliation summary', err);
  }
});

module.exports = router;