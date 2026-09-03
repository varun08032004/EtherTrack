import { Decimal } from 'decimal.js';

/**
 * ============================================================
 * INGESTION DOMAIN - CANONICAL CONTRACTS
 * ============================================================
 * 
 * This file contains the canonical domain contracts for the
 * Universal Ingestion Foundation. All ingestion pathways must
 * conform to these interfaces.
 * 
 * ============================================================
 */

// ============================================================
// INGESTION SOURCE TYPES
// ============================================================

export type IngestionSourceType =
  | 'MANUAL'
  | 'CSV'
  | 'EXCEL'
  | 'AI_DOCUMENT'
  | 'ERP'
  | 'API'
  | 'BLOCKCHAIN';

export type IngestionStatus =
  | 'RECEIVED'
  | 'PARSING'
  | 'PROFILED'
  | 'MAPPING'
  | 'VALIDATING'
  | 'NORMALIZING'
  | 'CALCULATING'
  | 'COMPLETED'
  | 'PARTIAL_SUCCESS'
  | 'REQUIRES_MAPPING'
  | 'REQUIRES_REVIEW'
  | 'FAILED';

export type IngestionErrorCode =
  | 'INVALID_INGESTION_REQUEST'
  | 'UNSUPPORTED_SOURCE_TYPE'
  | 'INVALID_SOURCE_PAYLOAD'
  | 'MISSING_ORGANIZATION'
  | 'MISSING_REQUIRED_FIELD'
  | 'INVALID_FIELD_VALUE'
  | 'AMBIGUOUS_FIELD_MAPPING'
  | 'AMBIGUOUS_DATE_FORMAT'
  | 'INVALID_DATE'
  | 'INVALID_UNIT'
  | 'UNKNOWN_ACTIVITY'
  | 'AMBIGUOUS_ACTIVITY'
  | 'INVALID_QUANTITY'
  | 'DUPLICATE_RECORD'
  | 'LOW_CONFIDENCE_DATA'
  | 'REQUIRES_USER_REVIEW'
  | 'NORMALIZATION_FAILED'
  | 'CALCULATION_FAILED'
  | 'INGESTION_FAILED';

export interface ConfidenceScore {
  score: number;
  level: 'HIGH' | 'MEDIUM' | 'LOW' | 'UNKNOWN';
  source: 'EXACT' | 'RULE' | 'HEURISTIC' | 'AI' | 'USER';
}

export type FieldMappingMethod =
  | 'EXACT'
  | 'ALIAS'
  | 'PATTERN'
  | 'HEURISTIC'
  | 'AI'
  | 'USER_CONFIRMED';

export interface FieldMapping {
  sourceField: string;
  canonicalField: string;
  confidence: number;
  mappingMethod: FieldMappingMethod;
  requiresConfirmation: boolean;
}

export interface IngestionError {
  code: IngestionErrorCode;
  message: string;
  field?: string;
  row?: number;
  sheet?: string;
  recordId?: string;
  severity: 'ERROR' | 'WARNING';
  suggestedResolution?: string;
  metadata?: Record<string, any>;
}

// ============================================================
// INGESTION REQUEST / RESPONSE
// ============================================================

export interface IngestionRequest {
  ingestionId?: string;
  organizationId: string;
  sourceType: IngestionSourceType;
  sourceSystem?: string;
  payload: unknown;
  reportingPeriodId?: string;
  idempotencyKey?: string;
  metadata?: Record<string, unknown>;
  requestedBy: string;
  requestedAt?: string;
}

export interface IngestionResponse {
  ingestionId: string;
  status: IngestionStatus;
  totalRecords: number;
  processedRecords: number;
  successfulRecords: number;
  failedRecords: number;
  requiresReviewRecords: number;
  errors: IngestionError[];
  warnings: IngestionError[];
  createdAt: string;
  updatedAt: string;
}

// ============================================================
// RAW INGESTION RECORD
// ============================================================

export interface RawIngestionRecord {
  recordId: string;
  ingestionId: string;
  sourceType: IngestionSourceType;
  rawData: Record<string, unknown>;
  rowNumber?: number;
  sheetName?: string;
  sourceReference?: string;
  sourceSystem?: string;
  extractionMetadata?: Record<string, unknown>;
  createdAt: string;
}

// ============================================================
// PARSED ACTIVITY CANDIDATE
// ============================================================

export interface ParsedActivityCandidate {
  candidateId: string;
  ingestionId: string;
  rawRecordId: string;
  fields: {
    activityType?: unknown;
    quantity?: unknown;
    unit?: unknown;
    activityDate?: unknown;
    country?: unknown;
    region?: unknown;
    facilityReference?: unknown;
    assetReference?: unknown;
    emissionSourceReference?: unknown;
    methodology?: unknown;
  };
  confidence: ConfidenceScore;
  fieldConfidence?: Record<string, ConfidenceScore>;
  metadata?: Record<string, unknown>;
}

// ============================================================
// FIELD MAPPING CONTRACT
// ============================================================

export interface FieldMapping {
  sourceField: string;
  canonicalField: string;
  confidence: number;
  mappingMethod: FieldMappingMethod;
  requiresConfirmation: boolean;
}

export interface FieldMappingResult {
  canonicalData: Record<string, unknown>;
  mappings: FieldMapping[];
  unmappedFields: string[];
  errors: IngestionError[];
  warnings: IngestionError[];
}

// ============================================================
// INGESTION JOB
// ============================================================

export interface IngestionJob {
  id: string;
  organizationId: string;
  sourceType: IngestionSourceType;
  status: IngestionStatus;
  totalRecords: number;
  processedRecords: number;
  successfulRecords: number;
  failedRecords: number;
  requiresReviewRecords: number;
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  completedAt?: string;
  errorSummary?: Record<string, number>;
}

export interface IngestionJobProgress {
  jobId: string;
  currentStage: IngestionStatus;
  progress: number; // 0-100
  currentRecord?: number;
  totalRecords: number;
  estimatedTimeRemaining?: number;
}

// ============================================================
// INGESTION RESULT
// ============================================================

export interface IngestionResult {
  success: boolean;
  ingestionId: string;
  status: IngestionStatus;
  job?: IngestionJob;
  activities: NormalizedActivityResult[];
  errors: IngestionError[];
  warnings: IngestionError[];
}

export interface NormalizedActivityResult {
  recordId: string;
  ingestionId: string;
  rawRecordId: string;
  activity: any; // Will be NormalizedActivity from activityNormalizationService
  calculation: any; // CalculationResult from calculationEngine
  inputHash: string;
  calculationHash: string;
  provenance: any; // CalculationProvenance
  status: 'valid' | 'ambiguous' | 'error';
  errors: IngestionError[];
  warnings: IngestionError[];
}

// ============================================================
// ERROR CLASS
// ============================================================

export class IngestionError extends Error {
  constructor(
    message: string,
    public readonly code: IngestionErrorCode,
    public readonly field?: string,
    public readonly row?: number,
    public readonly sheet?: string,
    public readonly recordId?: string,
    public readonly severity: 'ERROR' | 'WARNING' = 'ERROR',
    public readonly suggestedResolution?: string,
    public readonly metadata?: Record<string, any>
  ) {
    super(message);
    this.name = 'IngestionError';
  }
}

export function isIngestionError(error: unknown): error is IngestionError {
  return error instanceof IngestionError;
}

export { Decimal } from 'decimal.js';

export const INGESTION_SOURCE_TYPES: IngestionSourceType[] = [
  'MANUAL',
  'CSV',
  'EXCEL',
  'AI_DOCUMENT',
  'ERP',
  'API',
  'BLOCKCHAIN'
];

export const INGESTION_STATUSES: IngestionStatus[] = [
  'RECEIVED',
  'PARSING',
  'PROFILED',
  'MAPPING',
  'VALIDATING',
  'NORMALIZING',
  'CALCULATING',
  'COMPLETED',
  'PARTIAL_SUCCESS',
  'REQUIRES_MAPPING',
  'REQUIRES_REVIEW',
  'FAILED'
];

export function validateIngestionRequest(request: any): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!request?.organizationId) {
    errors.push('organizationId is required');
  }
  if (!request?.sourceType) {
    errors.push('sourceType is required');
  }
  if (!INGESTION_SOURCE_TYPES.includes(request?.sourceType)) {
    errors.push(`sourceType must be one of: ${INGESTION_SOURCE_TYPES.join(', ')}`);
  }
  if (!request?.requestedBy) {
    errors.push('requestedBy is required');
  }
  if (!request?.payload) {
    errors.push('payload is required');
  }

  return { valid: errors.length === 0, errors };
}

export function isValidIngestionStatus(status: string): status is IngestionStatus {
  return INGESTION_STATUSES.includes(status as IngestionStatus);
}

export function isValidIngestionSourceType(type: string): type is IngestionSourceType {
  return INGESTION_SOURCE_TYPES.includes(type as IngestionSourceType);
}