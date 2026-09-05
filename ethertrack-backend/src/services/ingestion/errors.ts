/**
 * ============================================================
 * INGESTION ERRORS - STRUCTURED ERROR CODES
 * ============================================================
 * 
 * Strongly typed error codes for the ingestion pipeline.
 * All ingestion pathways must use these standardized errors.
 * 
 * ============================================================
 */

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

export interface IngestionErrorMetadata {
  field?: string;
  row?: number;
  sheet?: string;
  recordId?: string;
  severity: 'ERROR' | 'WARNING';
  suggestedResolution?: string;
  metadata?: Record<string, any>;
}

/**
 * Pre-defined error factory functions for consistent error creation
 */
export const IngestionErrors = {
  invalidRequest: (message: string, metadata?: Record<string, any>) => ({
    code: 'INVALID_INGESTION_REQUEST' as const,
    message,
    severity: 'ERROR' as const,
    metadata
  }),

  unsupportedSourceType: (sourceType: string) => ({
    code: 'UNSUPPORTED_SOURCE_TYPE' as const,
    message: `Unsupported source type: ${sourceType}`,
    severity: 'ERROR' as const,
    metadata: { sourceType }
  }),

  invalidPayload: (message: string, metadata?: Record<string, any>) => ({
    code: 'INVALID_SOURCE_PAYLOAD' as const,
    message,
    severity: 'ERROR' as const,
    metadata
  }),

  missingOrganization: () => ({
    code: 'MISSING_ORGANIZATION' as const,
    message: 'Organization ID is required',
    severity: 'ERROR' as const
  }),

  missingRequiredField: (field: string, row?: number) => ({
    code: 'MISSING_REQUIRED_FIELD' as const,
    message: `Required field is missing: ${field}`,
    field,
    row,
    severity: 'ERROR' as const
  }),

  invalidFieldValue: (field: string, value: unknown, expectedType: string) => ({
    code: 'INVALID_FIELD_VALUE' as const,
    message: `Invalid value for field ${field}: expected ${expectedType}`,
    field,
    severity: 'ERROR' as const,
    metadata: { value, expectedType }
  }),

  ambiguousFieldMapping: (sourceField: string, candidates: string[]) => ({
    code: 'AMBIGUOUS_FIELD_MAPPING' as const,
    message: `Ambiguous field mapping for ${sourceField}: multiple candidates found`,
    field: sourceField,
    severity: 'WARNING' as const,
    suggestedResolution: 'Review and confirm the correct field mapping',
    metadata: { candidates }
  }),

  ambiguousDateFormat: (dateString: string, field?: string) => ({
    code: 'AMBIGUOUS_DATE_FORMAT' as const,
    message: `Ambiguous date format: ${dateString}`,
    field,
    severity: 'ERROR' as const,
    suggestedResolution: 'Use ISO 8601 format (YYYY-MM-DD)',
    metadata: { input: dateString }
  }),

  invalidDate: (dateString: string, field?: string) => ({
    code: 'INVALID_DATE' as const,
    message: `Invalid date: ${dateString}`,
    field,
    severity: 'ERROR' as const,
    suggestedResolution: 'Use ISO 8601 format (YYYY-MM-DD)'
  }),

  invalidUnit: (unit: string, field?: string, validUnits?: string[]) => ({
    code: 'INVALID_UNIT' as const,
    message: `Invalid or unsupported unit: ${unit}`,
    field,
    severity: 'ERROR' as const,
    suggestedResolution: validUnits ? `Use one of: ${validUnits.join(', ')}` : 'Use a valid unit code',
    metadata: { unit, validUnits }
  }),

  unknownActivity: (activity: string) => ({
    code: 'UNKNOWN_ACTIVITY' as const,
    message: `Unknown activity type: ${activity}`,
    field: 'activity',
    severity: 'ERROR' as const,
    suggestedResolution: 'Use a recognized activity type or contact administrator to add new activity types'
  }),

  ambiguousActivity: (activity: string, candidates: string[]) => ({
    code: 'AMBIGUOUS_ACTIVITY' as const,
    message: `Activity "${activity}" matches multiple known activities`,
    field: 'activity',
    severity: 'WARNING' as const,
    suggestedResolution: 'Select the correct activity from the suggestions',
    metadata: { candidates }
  }),

  invalidQuantity: (quantity: unknown, field?: string) => ({
    code: 'INVALID_QUANTITY' as const,
    message: `Invalid quantity: ${String(quantity)} - must be a positive number`,
    field,
    severity: 'ERROR' as const,
    suggestedResolution: 'Provide a positive numeric quantity'
  }),

  duplicateRecord: (recordId: string, duplicateOf: string, row?: number) => ({
    code: 'DUPLICATE_RECORD' as const,
    message: `Duplicate record detected: ${recordId} (matches ${duplicateOf})`,
    recordId,
    row,
    severity: 'WARNING' as const,
    metadata: { duplicateOf }
  }),

  lowConfidenceData: (field: string, confidence: number, row?: number) => ({
    code: 'LOW_CONFIDENCE_DATA' as const,
    message: `Low confidence extraction for ${field}: ${(confidence * 100).toFixed(0)}%`,
    field,
    row,
    severity: 'WARNING' as const,
    suggestedResolution: 'Review and confirm the extracted value'
  }),

  requiresUserReview: (message: string, recordId?: string, row?: number) => ({
    code: 'REQUIRES_USER_REVIEW' as const,
    message,
    recordId,
    row,
    severity: 'WARNING' as const,
    suggestedResolution: 'Review and confirm the data before proceeding'
  }),

  normalizationFailed: (message: string, recordId?: string, row?: number, details?: Record<string, any>) => ({
    code: 'NORMALIZATION_FAILED' as const,
    message,
    recordId,
    row,
    severity: 'ERROR' as const,
    metadata: details
  }),

  calculationFailed: (message: string, recordId?: string, row?: number, details?: Record<string, any>) => ({
    code: 'CALCULATION_FAILED' as const,
    message,
    recordId,
    row,
    severity: 'ERROR' as const,
    metadata: details
  }),

  ingestionFailed: (message: string, details?: Record<string, any>) => ({
    code: 'INGESTION_FAILED' as const,
    message,
    severity: 'ERROR' as const,
    metadata: details
  })
};

export type IngestionErrorCodeType = IngestionErrorCode;

export const INGESTION_ERROR_CODES: IngestionErrorCode[] = [
  'INVALID_INGESTION_REQUEST',
  'UNSUPPORTED_SOURCE_TYPE',
  'INVALID_SOURCE_PAYLOAD',
  'MISSING_ORGANIZATION',
  'MISSING_REQUIRED_FIELD',
  'INVALID_FIELD_VALUE',
  'AMBIGUOUS_FIELD_MAPPING',
  'AMBIGUOUS_DATE_FORMAT',
  'INVALID_DATE',
  'INVALID_UNIT',
  'UNKNOWN_ACTIVITY',
  'AMBIGUOUS_ACTIVITY',
  'INVALID_QUANTITY',
  'DUPLICATE_RECORD',
  'LOW_CONFIDENCE_DATA',
  'REQUIRES_USER_REVIEW',
  'NORMALIZATION_FAILED',
  'CALCULATION_FAILED',
  'INGESTION_FAILED'
];

export function isIngestionErrorCode(code: string): code is IngestionErrorCode {
  return INGESTION_ERROR_CODES.includes(code as IngestionErrorCode);
}
// Individual exports for direct access
export const invalidRequest = IngestionErrors.invalidRequest;
export const unsupportedSourceType = IngestionErrors.unsupportedSourceType;
export const invalidPayload = IngestionErrors.invalidPayload;
export const missingOrganization = IngestionErrors.missingOrganization;
export const missingRequiredField = IngestionErrors.missingRequiredField;
export const invalidFieldValue = IngestionErrors.invalidFieldValue;
export const ambiguousFieldMapping = IngestionErrors.ambiguousFieldMapping;
export const ambiguousDateFormat = IngestionErrors.ambiguousDateFormat;
export const invalidDate = IngestionErrors.invalidDate;
export const invalidUnit = IngestionErrors.invalidUnit;
export const unknownActivity = IngestionErrors.unknownActivity;
export const ambiguousActivity = IngestionErrors.ambiguousActivity;
export const invalidQuantity = IngestionErrors.invalidQuantity;
export const duplicateRecord = IngestionErrors.duplicateRecord;
export const lowConfidenceData = IngestionErrors.lowConfidenceData;
export const requiresUserReview = IngestionErrors.requiresUserReview;
export const normalizationFailed = IngestionErrors.normalizationFailed;
export const calculationFailed = IngestionErrors.calculationFailed;
export const ingestionFailed = IngestionErrors.ingestionFailed;
