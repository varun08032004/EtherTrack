import { Pool } from 'pg';
import 'dotenv/config';
import { v4 as uuidv4 } from 'uuid';
import {
  IngestionRequest,
  IngestionResponse,
  IngestionJob,
  IngestionJobProgress,
  IngestionResult,
  NormalizedActivityResult,
  IngestionSourceType,
  IngestionStatus,
  IngestionError,
  IngestionErrorCode,
  RawIngestionRecord,
  ParsedActivityCandidate,
  FieldMapping,
  IngestionErrorCode,
  validateIngestionRequest,
  isValidIngestionSourceType,
  isValidIngestionStatus,
  IngestionErrorCode,
  IngestionErrors
} from './domain';
import { IngestionErrors as Err } from './errors';
import { ActivityNormalizationEngine, RawActivityInput, NormalizationResult, NormalizedActivity } from '../activityNormalizationService';
import { CalculationEngine, CalculationRequest, CalculationResult } from '../calculationEngine';
import { FactorResolutionService } from '../factorResolutionService';

export interface IngestionContext {
  ingestionId: string;
  organizationId: string;
  sourceType: string;
  sourceSystem?: string;
  payload: unknown;
  reportingPeriodId?: string;
  idempotencyKey?: string;
  metadata?: Record<string, unknown>;
  requestedBy: string;
  requestedAt: string;
  status: 'initialized' | 'validating' | 'parsing' | 'mapping' | 'normalizing' | 'calculating' | 'completed' | 'failed';
  rawRecords: RawIngestionRecord[];
  parsedCandidates: ParsedActivityCandidate[];
  normalizedActivities: any[];
  calculations: any[];
  errors: any[];
  warnings: any[];
  startedAt: string;
  updatedAt: string;
  completedAt?: string;
  jobId?: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'partial';
}

export interface IngestionOptions {
  validateOnly?: boolean;
  skipCalculation?: boolean;
  skipNormalization?: boolean;
  skipFactorResolution?: boolean;
  dryRun?: boolean;
  requireUserConfirmationForLowConfidence?: boolean;
  maxRecords?: number;
}

export class IngestionEngine {
  private normalizationEngine: ActivityNormalizationEngine;
  private calculationEngine: CalculationEngine;
  private factorService: typeof FactorResolutionService;
  private pool: any;

  constructor() {
    this.normalizationEngine = new ActivityNormalizationEngine();
    this.calculationEngine = new CalculationEngine();
    this.factorService = require('../factorResolutionService').FactorResolutionService;
    this.pool = require('../../db/pool').safeQuery ? require('../../db/pool') : null;
  }

  /**
   * Initialize the ingestion engine
   */
  async initialize(): Promise<void> {
    await this.normalizationEngine.initialize();
    await this.calculationEngine.initialize();
  }

  /**
   * Validate an ingestion request
   */
  validateRequest(request: unknown): { valid: boolean; errors: string[] } {
    return validateIngestionRequest(request);
  }

  /**
   * Create a new ingestion job
   */
  async createJob(request: IngestionRequest, options: IngestionOptions = {}): Promise<IngestionJob> {
    const jobId = uuidv4();
    const ingestionId = uuidv4();
    const now = new Date().toISOString();

    // Validate request
    const validation = this.validateRequest(request);
    if (!validation.valid) {
      throw new Error(`Invalid ingestion request: ${validation.errors.join(', ')}`);
    }

    const job: IngestionJob = {
      id: jobId,
      organizationId: request.organizationId,
      sourceType: request.sourceType,
      status: 'RECEIVED',
      totalRecords: 0,
      processedRecords: 0,
      successfulRecords: 0,
      failedRecords: 0,
      requiresReviewRecords: 0,
      idempotencyKey: request.idempotencyKey,
      createdAt: now,
      updatedAt: now
    };

    return job;
  }

  /**
   * Validate ingestion request structure
   */
  private validateRequestStructure(request: any): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!request.organizationId) {
      errors.push('organizationId is required');
    }
    if (!request.sourceType) {
      errors.push('sourceType is required');
    }
    if (!['MANUAL', 'CSV', 'EXCEL', 'AI_DOCUMENT', 'ERP', 'API', 'BLOCKCHAIN'].includes(request.sourceType)) {
      errors.push(`Invalid sourceType: ${request.sourceType}`);
    }
    if (!request.payload) {
      errors.push('payload is required');
    }
    if (!request.requestedBy) {
      errors.push('requestedBy is required');
    }

    return { valid: errors.length === 0, errors };
  }

  /**
   * Create a raw ingestion record from payload
   */
  createRawRecord(
    ingestionId: string,
    sourceType: string,
    rawData: Record<string, unknown>,
    options: {
      rowNumber?: number;
      sheetName?: string;
      sourceReference?: string;
      sourceSystem?: string;
      extractionMetadata?: Record<string, unknown>;
    } = {}
  ): RawIngestionRecord {
    return {
      recordId: uuidv4(),
      ingestionId,
      sourceType,
      rawData,
      rowNumber: options.rowNumber,
      sheetName: options.sheetName,
      sourceReference: options.sourceReference,
      sourceSystem: options.sourceSystem,
      extractionMetadata: options.extractionMetadata,
      createdAt: new Date().toISOString()
    };
  }

  /**
   * Create a parsed activity candidate from raw data
   */
  createParsedCandidate(
    ingestionId: string,
    rawRecordId: string,
    fields: ParsedActivityCandidate['fields'],
    confidence: { score: number; level: 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN'; source: 'EXACT' | 'RULE' | 'HEURISTIC' | 'AI' | 'USER' },
    fieldConfidence?: Record<string, { score: number; level: 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN'; source: 'EXACT' | 'RULE' | 'HEURISTIC' | 'AI' | 'USER' }>,
    metadata?: Record<string, unknown>
  ): ParsedActivityCandidate {
    return {
      candidateId: uuidv4(),
      ingestionId,
      rawRecordId,
      fields,
      confidence,
      fieldConfidence,
      metadata
    };
  }

  /**
   * Create field mapping
   */
  createFieldMapping(
    sourceField: string,
    canonicalField: string,
    confidence: number,
    mappingMethod: FieldMappingMethod,
    requiresConfirmation: boolean = false
  ): FieldMapping {
    return {
      sourceField,
      canonicalField,
      confidence,
      mappingMethod,
      requiresConfirmation
    };
  }

  /**
   * Validate a parsed activity candidate
   */
  validateCandidate(candidate: ParsedActivityCandidate): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!candidate.fields.activityType && !candidate.fields.activityDate) {
      errors.push('At least one of activityType or activityDate must be provided');
    }

    if (candidate.fields.quantity !== undefined) {
      const qty = parseFloat(String(candidate.fields.quantity));
      if (isNaN(candidate.fields.quantity) || qty <= 0) {
        errors.push('Quantity must be a positive number');
      }
    }

    if (!candidate.fields.unit) {
      errors.push('Unit is required');
    }

    if (!candidate.fields.activityDate) {
      errors.push('activityDate is required');
    } else if (typeof candidate.fields.activityDate === 'string' && !/^\d{4}-\d{2}-\d{2}$/.test(candidate.fields.activityDate)) {
      errors.push('activityDate must be in YYYY-MM-DD format');
    }

    return { valid: errors.length === 0, errors };
  }

  /**
   * Process a single parsed candidate through the full pipeline
   */
  async processCandidate(
    candidate: ParsedActivityCandidate,
    organizationId: string,
    options: IngestionOptions = {}
  ): Promise<{
    success: boolean;
    activity?: any;
    calculation?: any;
    inputHash: string;
    calculationHash: string;
    errors: any[];
    warnings: any[];
  }> {
    // This is a placeholder - the actual implementation will use
    // ActivityNormalizationEngine and CalculationEngine
    // For now, return a placeholder result
    return {
      success: true,
      activity: null,
      calculation: null,
      inputHash: '',
      calculationHash: '',
      errors: [],
      warnings: []
    };
  }

  /**
   * Create an ingestion error
   */
  createError(
    code: IngestionErrorCode,
    message: string,
    options: {
      field?: string;
      row?: number;
      sheet?: string;
      recordId?: string;
      severity?: 'ERROR' | 'WARNING';
      suggestedResolution?: string;
      metadata?: Record<string, any>;
    } = {}
  ): IngestionError {
    return {
      code,
      message,
      field: options.field,
      row: options.row,
      sheet: options.sheet,
      recordId: options.recordId,
      severity: options.severity || 'ERROR',
      suggestedResolution: options.suggestedResolution,
      metadata: options.metadata
    };
  }

  /**
   * Get ingestion job progress
   */
  getJobProgress(job: IngestionJob): IngestionJobProgress {
    const progress = job.totalRecords > 0
      ? Math.round((job.processedRecords / job.totalRecords) * 100)
      : 0;

    return {
      jobId: job.id,
      currentStage: job.status,
      progress,
      currentRecord: job.processedRecords,
      totalRecords: job.totalRecords,
      estimatedTimeRemaining: job.processedRecords > 0 && job.startedAt
        ? Math.round((Date.now() - new Date(job.startedAt).getTime()) / job.processedRecords * (job.totalRecords - job.processedRecords))
        : undefined
    };
  }

  /**
   * Update job progress
   */
  async updateJobProgress(
    job: IngestionJob,
    updates: Partial<IngestionJob>
  ): Promise<IngestionJob> {
    return {
      ...job,
      ...updates,
      updatedAt: new Date().toISOString()
    };
  }
}

import { v4 as uuidv4 } from 'uuid';
import { safeQuery as query } from '../../db/pool.js';

function now(): string {
  return new Date().toISOString();
}