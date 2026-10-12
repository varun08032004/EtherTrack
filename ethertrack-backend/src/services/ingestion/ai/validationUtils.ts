import {
  TrustLevel,
  DocumentType,
  ExtractionStrategy,
  ExtractionMethod,
  ConfidenceBand,
  DuplicateClassification,
  AnomalyType,
  ReviewReason,
  PROTECTED_AUTHORITATIVE_FIELDS,
  CRITICAL_REQUIRED_FIELDS,
} from './types';

export interface SchemaValidationError {
  path: string;
  message: string;
  code: 'UNKNOWN_FIELD' | 'WRONG_TYPE' | 'INVALID_ENUM' | 'INVALID_RANGE' | 'MISSING_REQUIRED' | 'INVALID_NESTED' | 'PROTECTED_FIELD' | 'INVALID_TRUST_LEVEL' | 'INVALID_JSON';
  expected?: string;
  actual?: unknown;
}

export interface SchemaValidationWarning {
  path: string;
  message: string;
  code: 'DEPRECATED_FIELD' | 'LOW_CONFIDENCE' | 'MISSING_EVIDENCE' | 'INFERRED_VALUE';
}

const DOCUMENT_TYPES: DocumentType[] = [
  'ELECTRICITY_BILL', 'FUEL_INVOICE', 'PURCHASE_INVOICE', 'FREIGHT_INVOICE',
  'WASTE_MANIFEST', 'TRAVEL_DOCUMENT', 'PRODUCTION_REPORT', 'ERP_EXPORT',
  'BANK_STATEMENT', 'UNKNOWN', 'MULTI_ACTIVITY_DOCUMENT',
];

const EXTRACTION_STRATEGIES: ExtractionStrategy[] = [
  'TEXT', 'TABLE', 'OCR', 'MULTIMODAL', 'HYBRID', 'STRUCTURED_FILE',
];

const EXTRACTION_METHODS: ExtractionMethod[] = [
  'OCR', 'TEXT', 'TABLE', 'RULE', 'AI', 'DERIVED', 'USER_CONFIRMED',
];

const CONFIDENCE_BANDS: ConfidenceBand[] = [
  'AUTO_APPROVE', 'HIGH_CONFIDENCE', 'REVIEW_RECOMMENDED', 'MANUAL_REVIEW_REQUIRED', 'REJECT',
];

const DUPLICATE_CLASSIFICATIONS: DuplicateClassification[] = [
  'EXACT_DUPLICATE', 'LIKELY_DUPLICATE', 'POSSIBLE_DUPLICATE', 'UNIQUE', 'LEGITIMATE_RECURRING',
];

const ANOMALY_TYPES: AnomalyType[] = [
  'QUANTITY_ANOMALY', 'UNIT_ANOMALY', 'DATE_ANOMALY', 'ARITHMETIC_ANOMALY',
  'DUPLICATE_ANOMALY', 'OCR_ANOMALY', 'OUT_OF_RANGE', 'MISSING_CRITICAL_FIELD',
];

const REVIEW_REASONS: ReviewReason[] = [
  'LOW_CONFIDENCE', 'AMBIGUOUS_ACTIVITY', 'MISSING_QUANTITY', 'MISSING_UNIT',
  'UNIT_INCOMPATIBLE', 'ANOMALY_DETECTED', 'DUPLICATE_SUSPECTED', 'MISSING_DATE',
  'AMBIGUOUS_DATE', 'MISSING_GEOGRAPHY',
];

const TRUST_LEVELS: TrustLevel[] = [
  'UNTRUSTED_SOURCE', 'EXTRACTED', 'INFERRED', 'VALIDATED', 'CANONICAL', 'AUTHORITATIVE',
];

export function validateEnum<T extends string>(value: unknown, allowed: readonly string[], path: string): SchemaValidationError | null {
  if (typeof value !== 'string' || !allowed.includes(value as typeof allowed[number])) {
    return {
      path,
      message: `Invalid enum value. Expected one of: ${allowed.join(', ')}`,
      code: 'INVALID_ENUM',
      expected: allowed.join(', '),
      actual: value,
    };
  }
  return null;
}

export function validateType(value: unknown, expectedType: string, path: string): SchemaValidationError | null {
  const actualType = typeof value;
  if (actualType !== expectedType) {
    return {
      path,
      message: `Wrong type. Expected ${expectedType}, got ${actualType}`,
      code: 'WRONG_TYPE',
      expected: expectedType,
      actual: value,
    };
  }
  return null;
}

export function validateNumberRange(value: unknown, min: number, max: number, path: string): SchemaValidationError | null {
  const num = Number(value);
  if (isNaN(num) || num < min || num > max) {
    return {
      path,
      message: `Number out of range [${min}, ${max}]`,
      code: 'INVALID_RANGE',
      expected: `[${min}, ${max}]`,
      actual: value,
    };
  }
  return null;
}

export function validateRequiredFields(obj: Record<string, unknown>, required: readonly string[], path: string): SchemaValidationError[] {
  const errors: SchemaValidationError[] = [];
  for (const field of required) {
    if (!(field in obj) || obj[field] === undefined || obj[field] === null) {
      errors.push({
        path: `${path}.${field}`,
        message: `Required field missing: ${field}`,
        code: 'MISSING_REQUIRED',
      });
    }
  }
  return errors;
}

export function validateUnknownFields(obj: Record<string, unknown>, allowedFields: string[], path: string): SchemaValidationError[] {
  const errors: SchemaValidationError[] = [];
  for (const key of Object.keys(obj)) {
    if (!allowedFields.includes(key)) {
      errors.push({
        path: `${path}.${key}`,
        message: `Unknown field not allowed in strict schema: ${key}`,
        code: 'UNKNOWN_FIELD',
        actual: key,
      });
    }
  }
  return errors;
}

export function validateProtectedFields(obj: Record<string, unknown>, path: string): SchemaValidationError[] {
  const errors: SchemaValidationError[] = [];
  for (const field of PROTECTED_AUTHORITATIVE_FIELDS) {
    if (field in obj) {
      errors.push({
        path: `${path}.${field}`,
        message: `Protected authoritative field must not be set by AI: ${field}`,
        code: 'PROTECTED_FIELD',
        actual: field,
      });
    }
  }
  return errors;
}