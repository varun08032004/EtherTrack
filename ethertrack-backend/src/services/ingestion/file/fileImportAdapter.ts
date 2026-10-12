import { 
  FileIngestionJob, 
  FileIngestionResult, 
  ParsedRow, 
  SheetDiscoveryResult,
  ColumnMapping,
  TargetField,
  RowProcessingStatus,
  RowProcessingError,
  RowProcessingWarning,
  RowProcessingResult
} from './types';
import { discoverSheets, selectSheets, getSheetRanking } from './sheetDiscovery';
import { parseCSV, parseCSVSheet, CSVSheetResult } from './csvParser';
import { parseExcel, parseExcelSheet, ExcelSheetResult } from './excelParser';
import { mapColumns } from './columnMapper';
import { IngestionEngine } from '../ingestionEngine';
import { ActivityNormalizationEngine, RawActivityInput } from '../../activityNormalizationService';
import { CalculationEngine } from '../../calculationEngine';
import { CachedFactorResolutionService } from '../../cachedFactorResolutionService';
import { Decimal } from 'decimal.js';
import { createHash } from 'crypto';
import { duplicateDetector } from '../../ai/duplicateDetector';
import { reviewQueue, addToReviewQueue } from '../ai/reviewQueue';

export interface FileImportOptions {
  organizationId: string;
  userId: string;
  idempotencyKey?: string;
  reportingPeriodId?: string;
  selectedSheets?: string[];
  minActivityLikelihood?: number;
  metadata?: Record<string, unknown>;
}

export interface FileImportContext {
  fileName: string;
  fileBuffer: Buffer;
  mimeType: string;
  options: FileImportOptions;
}

export class FileImportAdapter {
  private ingestionEngine: IngestionEngine;
  private normalizationEngine: ActivityNormalizationEngine;
  private calculationEngine: CalculationEngine;

  constructor() {
    this.ingestionEngine = new IngestionEngine();
    this.normalizationEngine = new ActivityNormalizationEngine();
    this.calculationEngine = new CalculationEngine();
  }

  async initialize(): Promise<void> {
    await this.normalizationEngine.initialize();
    await this.calculationEngine.initialize();
  }

  async discoverSheets(
    buffer: Buffer, 
    mimeType: string, 
    options?: { minActivityLikelihood?: number }
  ): Promise<SheetDiscoveryResult[]> {
    return discoverSheets(buffer, mimeType, options);
  }

  getSheetRanking(discoveries: SheetDiscoveryResult[]): string {
    return getSheetRanking(discoveries);
  }

  async processFile(context: FileImportContext): Promise<FileIngestionResult> {
    const { fileName, fileBuffer, mimeType, options } = context;
    const fileHash = this.computeFileHash(fileBuffer);
    const jobId = `file-import-${fileHash}-${Date.now()}`;

    // Check file-level idempotency
    const existingJob = await this.checkFileIdempotency(fileHash, options.organizationId);
    if (existingJob) {
      return this.buildExistingJobResult(existingJob);
    }

    // Step 1: Sheet Discovery
    const discoveries = discoverSheets(fileBuffer, mimeType, {
      minActivityLikelihood: options.minActivityLikelihood || 15,
      maxSheetsToProcess: 10
    });

    // Step 2: Sheet Selection
    let selectedDiscoveries = discoveries;
    if (options.selectedSheets && options.selectedSheets.length > 0) {
      selectedDiscoveries = selectSheets(discoveries, options.selectedSheets);
    }

    const selectedSheets = selectedDiscoveries.filter(d => d.isSelected);
    if (selectedSheets.length === 0) {
      throw new Error('No sheets selected for import');
    }

    // Step 3: Parse each selected sheet
    const allParsedRows: ParsedRow[] = [];
    const sheetResults: Map<string, { rows: ParsedRow[]; mappings: ColumnMapping[] }> = new Map();

    for (const discovery of selectedSheets) {
      let sheets: (ExcelSheetResult | CSVSheetResult)[];
      
      if (mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
          mimeType === 'application/vnd.ms-excel') {
        const allSheets = parseExcel(fileBuffer);
        const sheet = allSheets.find(s => s.sheetName === discovery.sheetName);
        if (!sheet) continue;
        sheets = [sheet];
      } else {
        sheets = parseCSV(fileBuffer);
      }

      for (const sheet of sheets) {
        // Map columns for this sheet
        const mappings = mapColumns(
          sheet.headers,
          sheet.sampleRows,
          { 
            activityTypes: Array.from(new Set(sheet.sampleRows.map(r => r.activity || r.activityType || '').filter(Boolean)))
          }
        );

        // Parse rows
        let parsedRows: ParsedRow[];
        if (mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
            mimeType === 'application/vnd.ms-excel') {
          parsedRows = parseExcelSheet(sheet, mappings, { 
            scope: options.metadata?.defaultScope as 1 | 2 | 3 
          });
        } else {
          parsedRows = parseCSVSheet(sheet, mappings, { 
            scope: options.metadata?.defaultScope as 1 | 2 | 3 
          });
        }

        allParsedRows.push(...parsedRows);
        sheetResults.set(discovery.sheetName, { rows: parsedRows, mappings });
      }
    }

    // Step 4: Process ALL rows through pipeline (not just VALID ones)
    const rowResults: RowProcessingResult[] = [];
    
    for (const row of allParsedRows) {
      const rowResult = await this.processRowThroughPipeline(row, options, fileHash, jobId, mimeType);
      rowResults.push(rowResult);
    }

    // Calculate aggregates
    const calculatedRows = rowResults.filter(r => r.status === 'CALCULATED').length;
    const reviewRequiredRows = rowResults.filter(r => r.status === 'REVIEW_REQUIRED').length;
    const rejectedRows = rowResults.filter(r => r.status === 'REJECTED').length;
    const failedRows = rowResults.filter(r => r.status === 'FAILED').length;
    const parsedRows = rowResults.filter(r => r.status === 'PARSED' || r.status === 'VALIDATED').length;
    const warningRows = allParsedRows.filter(r => r.status === 'WARNING').length;

    // Build job record
    const job: FileIngestionJob = {
      jobId,
      organizationId: options.organizationId,
      fileName,
      fileHash,
      fileSize: fileBuffer.length,
      mimeType,
      sourceType: mimeType.includes('excel') ? 'EXCEL' : 'CSV',
      status: failedRows > 0 && calculatedRows === 0 ? 'FAILED' : 
              reviewRequiredRows > 0 || rejectedRows > 0 ? 'PARTIAL_SUCCESS' : 'COMPLETED',
      totalRows: allParsedRows.length,
      successfulRows: rowResults.filter(r => r.status === 'CALCULATED').length,
      failedRows: rowResults.filter(r => r.status === 'FAILED' || r.status === 'REJECTED').length,
      warningRows: allParsedRows.filter(r => r.status === 'WARNING').length,
      sheets: discoveries,
      createdAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
      createdBy: options.userId,
      metadata: options.metadata
    };

    // Persist job and row results
    await this.persistJobAndRows(job, rowResults, fileHash);

    return {
      jobId,
      totalRows: allParsedRows.length,
      processedRows: allParsedRows.length,
      calculatedRows,
      reviewRequiredRows,
      rejectedRows,
      failedRows,
      warningRows,
      results: allParsedRows,
      rowResults,
      ingestionJob: job,
      calculationResults: rowResults.map(r => ({
        rowNumber: r.rowNumber,
        sheet: r.sheetName,
        status: r.status,
        calculationId: r.calculationId,
        errors: r.errors,
        warnings: r.warnings
      }))
    };
  }

  private async processRowThroughPipeline(
    row: ParsedRow,
    options: FileImportOptions,
    fileHash: string,
    jobId: string,
    mimeType: string
  ): Promise<RowProcessingResult> {
    const rowId = `row-${row.rowNumber}-${row.sheetName}-${Date.now()}`;
    const now = new Date().toISOString();
    const errors: RowProcessingError[] = [];
    const warnings: RowProcessingWarning[] = [];
    const reviewReasons: string[] = [];
    let status: RowProcessingStatus = 'PARSED';
    let normalizedActivity: any = null;
    let calculationId: string | null = null;

    // Helper to add error
    const addError = (code: string, message: string, field?: string, stage: RowProcessingError['stage'] = 'UNKNOWN', severity: 'ERROR' | 'WARNING' = 'ERROR', suggestedResolution?: string, metadata?: Record<string, any>) => {
      errors.push({ code, message, field, severity, stage, suggestedResolution, metadata });
    };

    const addWarning = (code: string, message: string, field?: string, stage: RowProcessingWarning['stage'] = 'UNKNOWN', metadata?: Record<string, any>) => {
      warnings.push({ code, message, field, stage, metadata });
    };

    // Preserve original raw row
    const originalRawRow = { ...row.rawData };
    const parsedFields = { ...row.mappedData };

    try {
      // Stage 1: Check if row has parse errors (already marked INVALID during parsing)
      if (row.status === 'INVALID') {
        status = 'REJECTED';
        for (const err of row.errors) {
          addError(err.code, err.message, err.field, 'PARSING', err.severity, undefined, { rawValue: err.rawValue });
        }
        return this.buildRowResult(row, jobId, fileHash, mimeType, originalRawRow, parsedFields, status, errors, warnings, reviewReasons, normalizedActivity, calculationId, now);
      }

      // Stage 2: Validation
      status = 'VALIDATED';
      const activityCandidate = row.activityCandidates[0];
      if (!activityCandidate) {
        addError('MISSING_ACTIVITY_CANDIDATE', 'No activity candidate found for row', undefined, 'VALIDATION', 'ERROR', 'Ensure activity type column is mapped correctly');
        status = 'REJECTED';
        return this.buildRowResult(row, jobId, fileHash, mimeType, originalRawRow, parsedFields, status, errors, warnings, reviewReasons, normalizedActivity, calculationId, now);
      }

      // Check required fields
      const requiredFields = [
        { field: 'quantity' as TargetField, value: row.mappedData.quantity },
        { field: 'unit' as TargetField, value: row.mappedData.unit },
        { field: 'activityDate' as TargetField, value: row.mappedData.activityDate },
      ];

      for (const req of requiredFields) {
        if (req.value === undefined || req.value === null || req.value === '') {
          addError('MISSING_REQUIRED_FIELD', `Required field is missing: ${req.field}`, req.field, 'VALIDATION', 'ERROR', `Provide a value for ${req.field}`);
        }
      }

      if (errors.some(e => e.severity === 'ERROR')) {
        status = 'REJECTED';
        return this.buildRowResult(row, jobId, fileHash, mimeType, originalRawRow, parsedFields, status, errors, warnings, reviewReasons, normalizedActivity, calculationId, now);
      }

      // Check for ambiguous activity
      if (activityCandidate.alternatives.length > 0) {
        const topAlt = activityCandidate.alternatives[0];
        if (activityCandidate.confidence - topAlt.confidence < 0.15) {
          reviewReasons.push('AMBIGUOUS_ACTIVITY');
          addWarning('AMBIGUOUS_ACTIVITY', `Activity "${activityCandidate.activityType}" has similar alternatives`, 'activityType', 'VALIDATION', { alternatives: activityCandidate.alternatives });
        }
      }

      // Check for low confidence
      if (activityCandidate.confidence < 0.5) {
        reviewReasons.push('LOW_CONFIDENCE');
        addWarning('LOW_CONFIDENCE_DATA', `Low confidence activity classification: ${(activityCandidate.confidence * 100).toFixed(0)}%`, 'activityType', 'VALIDATION', { confidence: activityCandidate.confidence });
      }

      // Stage 3: Normalization
      const rawInput: RawActivityInput = {
        date: row.mappedData.activityDate as string || new Date().toISOString().split('T')[0],
        activity: row.mappedData.activityType as string,
        quantity: row.mappedData.quantity as number,
        unit: row.mappedData.unit as string,
        scope: row.mappedData.scope as number,
        category: row.mappedData.category as string,
        methodologyId: row.mappedData.methodologyId as string || 'GHG_PROTOCOL_CORPORATE',
        methodologyVersion: row.mappedData.methodologyVersion as string || '2015',
        qualityTier: row.mappedData.qualityTier as string || 'ESTIMATED',
        evidenceIds: [],
        facilityId: row.mappedData.facility as string,
        assetId: row.mappedData.asset as string,
        emissionSourceId: row.mappedData.emissionSource as string,
        buId: row.mappedData.businessUnit as string,
        periodId: options.reportingPeriodId,
        factorVersionId: row.mappedData.factorVersionId as string,
        factorCode: row.mappedData.factorCode as string,
        geography: row.mappedData.geography as string,
        sector: row.mappedData.sector as string,
        calculationMethod: row.mappedData.calculationMethod as string || 'ACTIVITY_FACTOR',
        formulaId: row.mappedData.formulaId as string || 'ACTIVITY_FACTOR_V1',
        formulaVersion: row.mappedData.formulaVersion as string || '1.0.0',
        metadata: {
          ...row.mappedData.metadata,
          fileImport: {
            jobId: options.idempotencyKey,
            fileName: options.metadata?.fileName,
            rowNumber: row.rowNumber,
            sheetName: row.sheetName,
            sourceReportedCO2e: row.mappedData.co2e
          }
        },
        requestedBy: 'file-import',
        requestedAt: new Date().toISOString()
      };

      try {
        const normalizationResult = await this.normalizationEngine.normalize(rawInput);
        
        if (!normalizationResult.success || !normalizationResult.activity) {
          addError('NORMALIZATION_FAILED', `Normalization failed: ${normalizationResult.errors.map(e => e.message).join(', ')}`, undefined, 'NORMALIZATION', 'ERROR', undefined, { errors: normalizationResult.errors });
          status = 'REJECTED';
          return this.buildRowResult(row, jobId, fileHash, mimeType, originalRawRow, parsedFields, status, errors, warnings, reviewReasons, normalizedActivity, calculationId, now);
        }

        normalizedActivity = normalizationResult.activity;
        
        // Check for normalization warnings
        for (const warn of normalizationResult.warnings) {
          addWarning(warn.code, warn.message, warn.field, 'NORMALIZATION', { field: warn.field, severity: warn.severity });
          if (warn.severity === 'WARNING') {
            reviewReasons.push(warn.code);
          }
        }

        // Check for critical missing fields in normalized activity
        // Factor resolution happens in Stage 5, so don't fail here
        // if (!normalizedActivity.factorResolution) {
        //   addError('FACTOR_RESOLUTION_FAILED', 'No factor could be resolved for this activity', undefined, 'FACTOR_RESOLUTION', 'ERROR', 'Check activity type, unit, and geography are valid');
        //   status = 'REVIEW_REQUIRED';
        // }

        // Check for missing critical fields
        if (!normalizedActivity.normalizedQuantity || normalizedActivity.normalizedQuantity.isZero()) {
          addError('INVALID_QUANTITY', 'Normalized quantity is zero or missing', 'quantity', 'NORMALIZATION', 'ERROR', 'Provide a valid positive quantity');
          status = 'REJECTED';
        }

        if (!normalizedActivity.normalizedUnit) {
          addError('INVALID_UNIT', 'Normalized unit is missing', 'unit', 'NORMALIZATION', 'ERROR', 'Provide a valid unit');
          status = 'REJECTED';
        }

      } catch (normError) {
        addError('NORMALIZATION_FAILED', `Normalization error: ${normError instanceof Error ? normError.message : String(normError)}`, undefined, 'NORMALIZATION', 'ERROR');
        status = 'REJECTED';
        return this.buildRowResult(row, jobId, fileHash, mimeType, originalRawRow, parsedFields, status, errors, warnings, reviewReasons, normalizedActivity, calculationId, now);
      }

      // Stage 4: Duplicate Check
      if (normalizedActivity) {
        try {
          const duplicateCheck = await this.checkRowDuplicates(normalizedActivity, options.organizationId, fileHash);
          if (duplicateCheck.isDuplicate) {
            if (duplicateCheck.classification === 'EXACT_DUPLICATE' || duplicateCheck.classification === 'LIKELY_DUPLICATE') {
              addError('DUPLICATE_RECORD', `Duplicate business event detected: ${duplicateCheck.reasons.join(', ')}`, undefined, 'DUPLICATE_CHECK', 'WARNING', 'Verify if this is a legitimate re-submission', { classification: duplicateCheck.classification, reasons: duplicateCheck.reasons });
              reviewReasons.push('DUPLICATE_SUSPECTED');
              status = 'REVIEW_REQUIRED';
            } else if (duplicateCheck.classification === 'POSSIBLE_DUPLICATE') {
              addWarning('POSSIBLE_DUPLICATE', `Possible duplicate: ${duplicateCheck.reasons.join(', ')}`, undefined, 'DUPLICATE_CHECK', { classification: duplicateCheck.classification, reasons: duplicateCheck.reasons });
              reviewReasons.push('DUPLICATE_SUSPECTED');
              status = 'REVIEW_REQUIRED';
            }
          }
        } catch (dupError) {
          // Don't fail on duplicate check errors, just log
          addWarning('DUPLICATE_CHECK_FAILED', `Duplicate check failed: ${dupError instanceof Error ? dupError.message : String(dupError)}`, undefined, 'DUPLICATE_CHECK', { error: dupError instanceof Error ? dupError.message : String(dupError) });
        }
      }

      // Stage 5: Factor Resolution (if normalization succeeded and not rejected)
      if (normalizedActivity && !errors.some(e => e.severity === 'ERROR')) {
        if (!normalizedActivity.factorResolution) {
          try {
            const scopeNum = typeof normalizedActivity.scope === 'string' ? parseInt(normalizedActivity.scope, 10) : normalizedActivity.scope;
            const factorResult = await CachedFactorResolutionService.resolveFactor({
              activityType: normalizedActivity.activityType,
              unit: normalizedActivity.normalizedUnit || '',
              geography: normalizedActivity.geography || 'INDIA',
              scope: scopeNum as 1 | 2 | 3,
              calculationDate: normalizedActivity.activityDate || new Date().toISOString().split('T')[0],
              methodologyVersion: normalizedActivity.methodologyVersion,
            });
            if (factorResult.factor) {
              normalizedActivity.factorResolution = factorResult.factor;
            }
          } catch (factorError) {
            addWarning('FACTOR_RESOLUTION_FAILED', `Factor resolution failed: ${factorError instanceof Error ? factorError.message : String(factorError)}`, undefined, 'FACTOR_RESOLUTION', { error: factorError instanceof Error ? factorError.message : String(factorError) });
          }
        }
      }

      // Stage 6: Calculation
      if (normalizedActivity && !errors.some(e => e.severity === 'ERROR')) {
        try {
          // Use shared calculation engine instance instead of creating new one per row
          const calcEngine = this.calculationEngine;
          // Ensure it's initialized (should be done in adapter.initialize())
          
          const calcRequest = {
            calculationId: '',
            idempotencyKey: jobId ? `${jobId}-row-${row.rowNumber}-${row.sheetName}` : '',
            organizationId: options.organizationId,
            businessUnitId: row.mappedData.businessUnit as string,
            facilityId: row.mappedData.facility as string,
            assetId: row.mappedData.asset as string,
            emissionSourceId: row.mappedData.emissionSource as string,
            activityType: normalizedActivity.activityType,
            ghgpScope: typeof normalizedActivity.scope === 'string' ? parseInt(normalizedActivity.scope, 10) : normalizedActivity.scope,
            ghgpCategory: normalizedActivity.ghgpCategory || normalizedActivity.activityType,
            activityDate: normalizedActivity.activityDate,
            geography: normalizedActivity.geography || 'INDIA',
            sector: normalizedActivity.sector,
            methodologyId: rawInput.methodologyId,
            methodologyVersion: rawInput.methodologyVersion,
            qualityTier: rawInput.qualityTier,
            calculationMethod: rawInput.calculationMethod,
            formulaId: rawInput.formulaId,
            formulaVersion: rawInput.formulaVersion,
            metadata: rawInput.metadata,
            requestedBy: 'file-import',
            requestedAt: new Date().toISOString(),
            quantity: new Decimal(normalizedActivity.normalizedQuantity),
            unit: normalizedActivity.normalizedUnit,
            factorCode: normalizedActivity.factorResolution?.factorCode,
            factorVersionId: normalizedActivity.factorResolution?.factorVersionId,
          };

          const calcResult = await calcEngine.calculate(calcRequest);
          calculationId = calcResult.calculationId || '';
          status = 'CALCULATED';

          // Check for calculation warnings
          if (calcResult.warnings && calcResult.warnings.length > 0) {
            for (const warn of calcResult.warnings) {
              addWarning('CALCULATION_WARNING', warn.message || warn.code, undefined, 'CALCULATION', { code: warn.code });
            }
          }
        } catch (calcError) {
          addError('CALCULATION_FAILED', `Calculation failed: ${calcError instanceof Error ? calcError.message : String(calcError)}`, undefined, 'CALCULATION', 'ERROR');
          status = 'FAILED';
        }
      }

      // Determine final status based on errors/warnings
      if (errors.some(e => e.severity === 'ERROR')) {
        if (status === 'CALCULATED') status = 'FAILED';
        else if (status !== 'REJECTED') status = 'FAILED';
      } else if (reviewReasons.length > 0 && status !== 'REJECTED' && status !== 'FAILED') {
        status = 'REVIEW_REQUIRED';
      } else if (status !== 'CALCULATED' && status !== 'REJECTED' && status !== 'FAILED' && status !== 'REVIEW_REQUIRED') {
        status = 'VALIDATED';
      }

      // Check for review routing
      if (reviewReasons.length > 0 && status !== 'REJECTED' && status !== 'FAILED') {
        status = 'REVIEW_REQUIRED';
        await this.routeToReviewQueue(row, jobId, reviewReasons, normalizedActivity, options);
      }

    } catch (unexpectedError) {
      // Unexpected system error - don't swallow
      const error = unexpectedError instanceof Error ? unexpectedError : new Error(String(unexpectedError));
      addError('SYSTEM_ERROR', `Unexpected system error: ${error.message}`, undefined, 'UNKNOWN', 'ERROR');
      status = 'FAILED';
    }

    return this.buildRowResult(row, jobId, fileHash, mimeType, originalRawRow, parsedFields, status, errors, warnings, reviewReasons, normalizedActivity, calculationId, now);
  }

  private buildRowResult(
    row: ParsedRow,
    jobId: string,
    fileHash: string,
    mimeType: string,
    originalRawRow: Record<string, unknown>,
    parsedFields: Record<string, unknown>,
    status: RowProcessingStatus,
    errors: RowProcessingError[],
    warnings: RowProcessingWarning[],
    reviewReasons: string[],
    normalizedActivity: any,
    calculationId: string | null,
    now: string
  ): RowProcessingResult {
    return {
      jobId,
      rowId: `row-${row.rowNumber}-${row.sheetName}-${Date.now()}`,
      rowNumber: row.rowNumber,
      sheetName: row.sheetName,
      sourceFileName: '', // Will be filled by caller
      sourceFileHash: fileHash,
      ingestionSource: mimeType.includes('excel') ? 'EXCEL' : 'CSV',
      originalRawRow,
      parsedFields,
      normalizedActivity: normalizedActivity ? {
        activityType: normalizedActivity.activityType,
        normalizedQuantity: normalizedActivity.normalizedQuantity?.toString?.() || normalizedActivity.normalizedQuantity?.toString?.() || '0',
        normalizedUnit: normalizedActivity.normalizedUnit,
        activityDate: normalizedActivity.activityDate,
        scope: normalizedActivity.scope,
        ghgpCategoryCode: normalizedActivity.ghgpCategoryCode,
        ghgpCategory: normalizedActivity.ghgpCategory,
        factorResolution: normalizedActivity.factorResolution ? {
          factorId: normalizedActivity.factorResolution.factorId,
          factorVersionId: normalizedActivity.factorResolution.factorVersionId,
          factorCode: normalizedActivity.factorResolution.factorCode,
          factorValue: normalizedActivity.factorResolution.factorValue?.toString?.() || normalizedActivity.factorResolution.factorValue?.toString?.() || '0',
          unitNumerator: normalizedActivity.factorResolution.factorUnitNumerator,
          unitDenominator: normalizedActivity.factorResolution.factorUnitDenominator,
        } : null
      } : null,
      calculationId: row.calculationId || null,
      status,
      errors,
      warnings,
      reviewReasons,
      provenance: {
        fileHash: row.fileHash || '',
        rowNumber: row.rowNumber,
        sheetName: row.sheetName,
        parsedAt: new Date().toISOString(),
        normalizedAt: normalizedActivity ? new Date().toISOString() : undefined,
        calculatedAt: row.calculationId ? new Date().toISOString() : undefined,
        reviewedAt: undefined
      },
      timestamps: {
        parsedAt: new Date().toISOString(),
        validatedAt: status !== 'PARSED' ? new Date().toISOString() : undefined,
        normalizedAt: normalizedActivity ? new Date().toISOString() : undefined,
        calculatedAt: row.calculationId ? new Date().toISOString() : undefined,
        reviewedAt: undefined,
        completedAt: now
      }
    };
  }
private async routeToReviewQueue(
    row: ParsedRow,
    jobId: string,
    reviewReasons: string[],
    normalizedActivity: any,
    options: FileImportOptions
  ): Promise<void> {
    const reviewItem: any = {};
    reviewItem.ingestionId = options.idempotencyKey || '';
    reviewItem.candidateId = `row-${row.rowNumber}-${row.sheetName}`;
    reviewItem.reason = reviewReasons[0];
    reviewItem.extractedData = {
      activityId: `row-${row.rowNumber}-${row.sheetName}`,
      reconstructedActivity: {
        fields: {
          activityType: { value: normalizedActivity?.activityType, confidence: 0.8, source: { rawText: 'csv-import', extractionMethod: 'CSV' }, extractionMethod: 'CSV', normalized: false },
          quantity: { value: normalizedActivity?.normalizedQuantity?.toString() || '0', confidence: 0.8, source: { rawText: 'csv-import', extractionMethod: 'CSV' }, extractionMethod: 'CSV', normalized: false },
          unit: { value: normalizedActivity?.normalizedUnit || '', confidence: 0.8, source: { rawText: 'csv-import', extractionMethod: 'CSV' }, extractionMethod: 'CSV', normalized: false },
          activityDate: { value: normalizedActivity?.activityDate || '', confidence: 0.8, source: { rawText: 'csv-import', extractionMethod: 'CSV' }, extractionMethod: 'CSV', normalized: false },
          supplier: { value: row.mappedData.supplier || '', confidence: 0.7, source: { rawText: 'csv-import', extractionMethod: 'CSV' }, extractionMethod: 'CSV', normalized: false },
          facility: { value: row.mappedData.facility || '', confidence: 0.7, source: { rawText: 'csv-import', extractionMethod: 'CSV' }, extractionMethod: 'CSV', normalized: false },
          geography: { value: row.mappedData.geography || '', confidence: 0.7, source: { rawText: 'csv-import', extractionMethod: 'CSV' }, extractionMethod: 'CSV', normalized: false },
        },
        documentProvenance: { documentId: '', rawTextSnippet: '' },
        confidence: { overall: 0.7, confidenceBand: 'REVIEW_REQUIRED', criticalFieldWeights: {} },
        classification: { activityType: normalizedActivity?.activityType || '', scope: normalizedActivity?.scope || 1, category: normalizedActivity?.ghgpCategory || '', confidence: 0.7, alternatives: [] },
        anomalies: []
      },
      suggestedCorrections: [],
      priority: 'MEDIUM',
    };

    addToReviewQueue(reviewItem);
  }
  
  private async checkRowDuplicates(
    normalizedActivity: any,
    organizationId: string,
    fileHash: string
  ): Promise<{ isDuplicate: boolean; classification: string; reasons: string[] }> {
    // Build a lightweight activity object for duplicate detection
    const activityForDupCheck = {
      classification: {
        activityType: normalizedActivity.activityType,
        scope: normalizedActivity.scope,
      },
      reconstructedActivity: {
        fields: {
          quantity: { value: normalizedActivity.normalizedQuantity?.toNumber?.() || normalizedActivity.normalizedQuantity },
          unit: { value: normalizedActivity.normalizedUnit },
          activityDate: { value: normalizedActivity.activityDate },
          supplier: { value: '' },
        }
      },
      documentProvenance: { documentId: '', rawTextSnippet: '' }
    };

    try {
      const { duplicateDetector } = await import('../../ai/duplicateDetector');
      const result = await duplicateDetector.isDuplicateAllowed(activityForDupCheck, { strictMode: false });
      return {
        isDuplicate: !result.allowed,
        classification: result.classification,
        reasons: [result.reason]
      };
    } catch (e) {
      return { isDuplicate: false, classification: 'UNKNOWN', reasons: [] };
    }
  }

  private async checkFileIdempotency(fileHash: string, organizationId: string): Promise<FileIngestionJob | null> {
    // Check if this exact file was already imported for this organization
    try {
      const { safeQuery } = await import('../../../db/pool.js');
      const { rows } = await safeQuery(
        `SELECT * FROM file_ingestion_jobs 
         WHERE file_hash = $1 AND organization_id = $2 AND status IN ('COMPLETED', 'PARTIAL_SUCCESS')
         ORDER BY created_at DESC LIMIT 1`,
        [fileHash, organizationId]
      );
      return rows[0] || null;
    } catch (e) {
      return null;
    }
  }

  private buildExistingJobResult(existingJob: any): FileIngestionResult {
    return {
      jobId: existingJob.job_id,
      totalRows: existingJob.total_rows,
      processedRows: existingJob.total_rows,
      calculatedRows: existingJob.successful_rows,
      reviewRequiredRows: 0,
      rejectedRows: 0,
      failedRows: 0,
      warningRows: existingJob.warning_rows,
      results: [],
      rowResults: [],
      ingestionJob: existingJob,
      calculationResults: []
    };
  }

private async persistJobAndRows(job: FileIngestionJob, rowResults: any[], fileHash: string): Promise<void> {
    try {
      const { safeQuery, withTransaction } = await import('../../../db/pool.js');
      
      await withTransaction(async (client) => {
        // Insert job
        await client.query(
          `INSERT INTO file_ingestion_jobs 
           (job_id, organization_id, file_name, file_hash, file_size, mime_type, source_type, status, 
            total_rows, successful_rows, failed_rows, warning_rows, sheets, created_at, completed_at, created_by, metadata)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
           ON CONFLICT (job_id) DO UPDATE SET
             status = EXCLUDED.status,
             successful_rows = EXCLUDED.successful_rows,
             failed_rows = EXCLUDED.failed_rows,
             warning_rows = EXCLUDED.warning_rows,
             completed_at = EXCLUDED.completed_at,
             updated_at = NOW()`,
        [
          job.jobId, job.organizationId, job.fileName, job.fileHash, job.fileSize,
          job.mimeType, job.sourceType, job.status, job.totalRows, job.successfulRows,
          job.failedRows, job.warningRows, JSON.stringify(job.sheets),
          job.createdAt, job.completedAt, job.createdBy, JSON.stringify(job.metadata)
        ]);

        // Insert row results
        for (const rowResult of rowResults) {
          await client.query(
            `INSERT INTO file_ingestion_row_results
             (job_id, row_id, row_number, sheet_name, source_file_hash, ingestion_source,
              original_raw_row, parsed_fields, normalized_activity, calculation_id, status,
              errors, warnings, review_reasons, provenance, timestamps)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
             ON CONFLICT (row_id) DO UPDATE SET
               status = EXCLUDED.status,
               errors = EXCLUDED.errors,
               warnings = EXCLUDED.warnings,
               review_reasons = EXCLUDED.review_reasons,
               normalized_activity = EXCLUDED.normalized_activity,
               calculation_id = EXCLUDED.calculation_id,
               updated_at = NOW()`,
            [
              job.jobId,
              rowResult.rowId,
              rowResult.rowNumber,
              rowResult.sheetName,
              rowResult.sourceFileHash,
              rowResult.ingestionSource,
              JSON.stringify(rowResult.originalRawRow),
              JSON.stringify(rowResult.parsedFields),
              JSON.stringify(rowResult.normalizedActivity),
              rowResult.calculationId,
              rowResult.status,
              JSON.stringify(rowResult.errors),
              JSON.stringify(rowResult.warnings),
              JSON.stringify(rowResult.reviewReasons),
              JSON.stringify(rowResult.provenance),
              JSON.stringify(rowResult.timestamps)
            ]);
        }
      });
    } catch (e) {
      console.error('Failed to persist job and rows:', e);
      // Don't throw - don't fail the import if persistence fails
    }
  }

  private computeFileHash(buffer: Buffer): string {
    return createHash('sha256').update(buffer).digest('hex').substring(0, 16);
  }

  getSheetRanking(discoveries: SheetDiscoveryResult[]): string {
    return getSheetRanking(discoveries);
  }
}

// Export singleton instance
let fileImportAdapter: FileImportAdapter | null = null;

export async function getFileImportAdapter(): Promise<FileImportAdapter> {
  if (!fileImportAdapter) {
    fileImportAdapter = new FileImportAdapter();
    await fileImportAdapter.initialize();
  }
  return fileImportAdapter;
}

export default FileImportAdapter;