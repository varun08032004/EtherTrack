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
import {
  validateEnum,
  validateType,
  validateNumberRange,
  validateRequiredFields,
  validateUnknownFields,
  validateProtectedFields,
  SchemaValidationError,
  SchemaValidationWarning,
} from './validationUtils';

export interface SchemaValidationResult {
  valid: boolean;
  errors: SchemaValidationError[];
  warnings: SchemaValidationWarning[];
  sanitized?: unknown;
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

export function validateDocumentClassification(obj: unknown): SchemaValidationResult {
  if (!obj || typeof obj !== 'object') {
    return { valid: false, errors: [{ path: 'documentClassification', message: 'Must be an object', code: 'WRONG_TYPE' }], warnings: [] };
  }
  
  const dcObj = obj as Record<string, unknown>;
  const allowedFields = ['documentType', 'confidence', 'alternativeTypes', 'reasoning', 'detectedSignals', 'extractionStrategy'];
  
  const dcErrors: SchemaValidationError[] = [];
  
  const dcUnkErrors = validateUnknownFields(dcObj, allowedFields, 'documentClassification');
  dcErrors.push(...dcUnkErrors);
  dcErrors.push(...validateRequiredFields(dcObj, ['documentType', 'confidence', 'extractionStrategy'], 'documentClassification'));
  
  if ('documentType' in dcObj) {
    const err = validateEnum(dcObj.documentType, DOCUMENT_TYPES, 'documentClassification.documentType');
    if (err) dcErrors.push(err);
  }
  
  if ('confidence' in dcObj) {
    const err = validateNumberRange(dcObj.confidence, 0, 1, 'documentClassification.confidence');
    if (err) dcErrors.push(err);
  }
  
  if ('extractionStrategy' in dcObj) {
    const err = validateEnum(dcObj.extractionStrategy, EXTRACTION_STRATEGIES, 'documentClassification.extractionStrategy');
    if (err) dcErrors.push(err);
  }
  
  if ('alternativeTypes' in dcObj && Array.isArray(dcObj.alternativeTypes)) {
    for (let i = 0; i < (dcObj.alternativeTypes as unknown[]).length; i++) {
      const alt = (dcObj.alternativeTypes as unknown[])[i] as Record<string, unknown>;
      const err = validateEnum(alt?.documentType, DOCUMENT_TYPES, `documentClassification.alternativeTypes[${i}].documentType`);
      if (err) dcErrors.push(err);
      if ('confidence' in alt) {
        const err = validateNumberRange(alt.confidence, 0, 1, `documentClassification.alternativeTypes[${i}].confidence`);
        if (err) dcErrors.push(err);
      }
    }
  }
  
  return { valid: dcErrors.length === 0, errors: dcErrors, warnings: [], sanitized: dcErrors.length === 0 ? dcObj : undefined };
}

export function validateCarbonExtractionConfidence(obj: unknown): SchemaValidationResult {
  if (!obj || typeof obj !== 'object') {
    return { valid: false, errors: [{ path: 'confidence', message: 'Must be an object', code: 'WRONG_TYPE' }], warnings: [] };
  }
  
  const confObj = obj as Record<string, unknown>;
  const allowedFields = [
    'documentClassification', 'textExtraction', 'quantityExtraction', 'unitDetection',
    'activityClassification', 'temporalResolution', 'geographyResolution', 'hierarchyResolution',
    'overall', 'confidenceBand', 'criticalFieldWeights',
  ];
  
  const confErrors: SchemaValidationError[] = [];
  
  const confUnkErrors = validateUnknownFields(confObj, allowedFields, 'confidence');
  confErrors.push(...confUnkErrors);
  confErrors.push(...validateRequiredFields(confObj, ['overall', 'confidenceBand'], 'confidence'));
  
  const numericFields = [
    'documentClassification', 'textExtraction', 'quantityExtraction', 'unitDetection',
    'activityClassification', 'temporalResolution', 'geographyResolution', 'hierarchyResolution', 'overall',
  ];
  
  for (const field of numericFields) {
    if (field in confObj) {
      const err = validateNumberRange(confObj[field], 0, 1, `confidence.${field}`);
      if (err) confErrors.push(err);
    }
  }
  
  if ('confidenceBand' in confObj) {
    const err = validateEnum(confObj.confidenceBand, CONFIDENCE_BANDS, 'confidence.confidenceBand');
    if (err) confErrors.push(err);
  }
  
  return { valid: confErrors.length === 0, errors: confErrors, warnings: [], sanitized: confErrors.length === 0 ? confObj : undefined };
}

function validateExtractedFieldInternal(obj: Record<string, unknown>, path: string): SchemaValidationError[] {
  const errors: SchemaValidationError[] = [];
  const allowedFields = ['value', 'confidence', 'source', 'extractionMethod', 'normalized', 'normalizationDetails', 'trustMetadata'];
  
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
  
  const fieldName = path.split('.').pop() || '';
  if ('value' in obj) {
    const value = obj.value;
    if (fieldName === 'quantity' && typeof value !== 'number') {
      errors.push({ path: `${path}.value`, message: 'quantity value must be a number', code: 'WRONG_TYPE', expected: 'number', actual: value });
    }
    if (fieldName === 'activityType' && typeof value !== 'string') {
      errors.push({ path: `${path}.value`, message: 'activityType value must be a string', code: 'WRONG_TYPE', expected: 'string', actual: value });
    }
    if (fieldName === 'unit' && typeof value !== 'string') {
      errors.push({ path: `${path}.value`, message: 'unit value must be a string', code: 'WRONG_TYPE', expected: 'string', actual: value });
    }
    if (fieldName === 'activityDate' && typeof value !== 'string') {
      errors.push({ path: `${path}.value`, message: 'activityDate value must be a string', code: 'WRONG_TYPE', expected: 'string', actual: value });
    }
  }
  
  if ('confidence' in obj) {
    const err = validateNumberRange(obj.confidence, 0, 1, `${path}.confidence`);
    if (err) errors.push(err);
  }
  
  if ('normalized' in obj && typeof obj.normalized !== 'boolean') {
    errors.push({ path: `${path}.normalized`, message: 'normalized must be boolean', code: 'WRONG_TYPE', expected: 'boolean', actual: obj.normalized });
  }
  
  if ('trustMetadata' in obj && obj.trustMetadata) {
    const tm = obj.trustMetadata as Record<string, unknown>;
    if ('trustLevel' in tm) {
      const err = validateEnum(tm.trustLevel, TRUST_LEVELS, `${path}.trustMetadata.trustLevel`);
      if (err) errors.push(err);
    }
    if ('confidence' in tm) {
      const err = validateNumberRange(tm.confidence, 0, 1, `${path}.trustMetadata.confidence`);
      if (err) errors.push(err);
    }
  }
  
  return errors;
}

export function validateExtractedField(obj: unknown, path: string): SchemaValidationError[] {
  if (!obj || typeof obj !== 'object') {
    return [{ path, message: 'ExtractedField must be an object', code: 'WRONG_TYPE' }];
  }
  return validateExtractedFieldInternal(obj as Record<string, unknown>, path);
}

export function validateReconstructedActivity(obj: unknown, path: string): SchemaValidationResult {
  const recErrors: SchemaValidationError[] = [];
  
  if (!obj || typeof obj !== 'object') {
    return { valid: false, errors: [{ path, message: 'Must be an object', code: 'WRONG_TYPE' }], warnings: [] };
  }
  
  const recObj = obj as Record<string, unknown>;
  const allowedFields = ['fields', 'completenessScore', 'missingRequiredFields', 'derivations', 'readyForCalculation', 'validationStatus'];
  
  const recUnkErrors = validateUnknownFields(recObj, allowedFields, path);
  recErrors.push(...recUnkErrors);
  recErrors.push(...validateRequiredFields(recObj, ['fields', 'completenessScore', 'missingRequiredFields', 'derivations', 'readyForCalculation'], path));
  
  if ('completenessScore' in recObj) {
    const err = validateNumberRange(recObj.completenessScore, 0, 1, `${path}.completenessScore`);
    if (err) recErrors.push(err);
  }
  
  if ('fields' in recObj && recObj.fields && typeof recObj.fields === 'object') {
    const fields = recObj.fields as Record<string, unknown>;
    for (const [fieldName, fieldValue] of Object.entries(fields)) {
      if (fieldValue !== null && fieldValue !== undefined) {
        recErrors.push(...validateExtractedFieldInternal(fieldValue as Record<string, unknown>, `${path}.fields.${fieldName}`));
      }
    }
  }
  
  if ('validationStatus' in recObj && recObj.validationStatus) {
    const vs = recObj.validationStatus as Record<string, unknown>;
    const allowed = ['status', 'validatedFields', 'failedFields', 'criticalFieldMissing', 'validatedAt', 'validatedBy'];
    const vsErrors = validateUnknownFields(vs, allowed, `${path}.validationStatus`);
    recErrors.push(...vsErrors);
    if ('status' in vs) {
      const err = validateEnum(vs.status, ['PENDING', 'VALIDATED', 'FAILED'], `${path}.validationStatus.status`);
      if (err) recErrors.push(err);
    }
  }
  
  return { valid: recErrors.length === 0, errors: recErrors, warnings: [], sanitized: recErrors.length === 0 ? recObj : undefined };
}

export function validateAIExtractedActivity(obj: unknown): SchemaValidationResult {
  const errors: SchemaValidationError[] = [];
  
  if (!obj || typeof obj !== 'object') {
    return { valid: false, errors: [{ path: 'activity', message: 'Must be an object', code: 'WRONG_TYPE' }], warnings: [] };
  }
  
  const actObj = obj as Record<string, unknown>;
  const allowedFields = [
    'activityId', 'reconstructedActivity', 'documentProvenance', 'confidence',
    'classification', 'anomalies', 'reportedEmissionComparison', 'sourceClaims', 'trustAssessment',
  ];
  
  const actErrors: SchemaValidationError[] = [];
  
  const actUnkErrors = validateUnknownFields(actObj, allowedFields, 'activity');
  actErrors.push(...actUnkErrors);
  actErrors.push(...validateRequiredFields(actObj, ['activityId', 'reconstructedActivity', 'documentProvenance', 'confidence', 'classification'], 'activity'));
  
  // Validate protected fields are not set by AI
  actErrors.push(...validateProtectedFields(actObj, 'activity'));
  
  if ('activityId' in actObj) {
    const err = validateType(actObj.activityId, 'string', 'activity.activityId');
    if (err) actErrors.push(err);
  }
  
  if ('reconstructedActivity' in actObj) {
    const result = validateReconstructedActivity(actObj.reconstructedActivity, 'activity.reconstructedActivity');
    actErrors.push(...result.errors);
  }
  
  if ('documentProvenance' in actObj) {
    const dp = actObj.documentProvenance as Record<string, unknown>;
    const allowed = ['documentId', 'page', 'sheet', 'row', 'lineItemIndex', 'rawTextSnippet'];
    const dpErrors = validateUnknownFields(dp, allowed, 'activity.documentProvenance');
    actErrors.push(...dpErrors);
    const dpReqErrors = validateRequiredFields(dp, ['documentId'], 'activity.documentProvenance');
    actErrors.push(...dpReqErrors);
  }
  
  if ('confidence' in actObj) {
    const result = validateCarbonExtractionConfidence(actObj.confidence);
    actErrors.push(...result.errors);
  }
  
  if ('classification' in actObj) {
    const cls = actObj.classification as Record<string, unknown>;
    const allowed = ['activityType', 'scope', 'category', 'confidence', 'alternatives'];
    const clsErrors = validateUnknownFields(cls, allowed, 'activity.classification');
    actErrors.push(...clsErrors);
    const clsReqErrors = validateRequiredFields(cls, ['activityType', 'scope', 'category', 'confidence'], 'activity.classification');
    actErrors.push(...clsReqErrors);
    
    if ('scope' in cls) {
      const err = validateNumberRange(cls.scope, 1, 3, 'activity.classification.scope');
      if (err) actErrors.push(err);
      if (typeof cls.scope === 'number' && ![1, 2, 3].includes(cls.scope)) {
        actErrors.push({ path: 'activity.classification.scope', message: 'Scope must be 1, 2, or 3', code: 'INVALID_ENUM', expected: '1|2|3', actual: cls.scope });
      }
    }
    if ('confidence' in cls) {
      const err = validateNumberRange(cls.confidence, 0, 1, 'activity.classification.confidence');
      if (err) actErrors.push(err);
    }
  }
  
  if ('sourceClaims' in actObj && actObj.sourceClaims) {
    const sc = actObj.sourceClaims as Record<string, unknown>;
    const allowed = ['reportedCo2e', 'reportedFactor', 'reportedMethodology', 'rawText'];
    const scErrors = validateUnknownFields(sc, allowed, 'activity.sourceClaims');
    actErrors.push(...scErrors);
  }
  
  if ('trustAssessment' in actObj && actObj.trustAssessment) {
    const ta = actObj.trustAssessment as Record<string, unknown>;
    const allowed = ['overallTrustLevel', 'hasAuthoritativeFields', 'criticalFieldsTrustLevel', 'requiresReview'];
    const taErrors = validateUnknownFields(ta, allowed, 'activity.trustAssessment');
    actErrors.push(...taErrors);
    if ('overallTrustLevel' in ta) {
      const err = validateEnum(ta.overallTrustLevel, TRUST_LEVELS, 'activity.trustAssessment.overallTrustLevel');
      if (err) actErrors.push(err);
    }
  }
  
  return { valid: errors.length === 0, errors: actErrors, warnings: [], sanitized: actErrors.length === 0 ? actObj : undefined };
}

export function validateCarbonAIExtractionOutput(obj: unknown): SchemaValidationResult {
  const errors: SchemaValidationError[] = [];
  
  if (!obj || typeof obj !== 'object') {
    return { valid: false, errors: [{ path: 'output', message: 'Must be an object', code: 'WRONG_TYPE' }], warnings: [] };
  }
  
  const outObj = obj as Record<string, unknown>;
  const allowedFields = [
    'documentClassification', 'activities', 'confidence', 'warnings',
    'unresolvedAmbiguities', 'documentMetadata',
  ];
  
  const outErrors: SchemaValidationError[] = [];
  
  const outUnkErrors = validateUnknownFields(outObj, allowedFields, 'output');
  outErrors.push(...outUnkErrors);
  outErrors.push(...validateRequiredFields(outObj, ['documentClassification', 'activities', 'confidence', 'documentMetadata'], 'output'));
  
  if ('documentClassification' in outObj) {
    const result = validateDocumentClassification(outObj.documentClassification);
    outErrors.push(...result.errors);
  }
  
  if ('confidence' in outObj) {
    const result = validateCarbonExtractionConfidence(outObj.confidence);
    outErrors.push(...result.errors);
  }
  
  if ('activities' in outObj && Array.isArray(outObj.activities)) {
    if (outObj.activities.length === 0) {
      outErrors.push({ path: 'output.activities', message: 'At least one activity is required', code: 'MISSING_REQUIRED' });
    }
    for (let i = 0; i < (outObj.activities as unknown[]).length; i++) {
      const result = validateAIExtractedActivity((outObj.activities as unknown[])[i]);
      outErrors.push(...result.errors.map(e => ({ ...e, path: `activities[${i}].${e.path.replace('activity.', '')}` })));
    }
  }
  
  if ('documentMetadata' in outObj) {
    const dm = outObj.documentMetadata as Record<string, unknown>;
    const allowed = ['documentId', 'fileName', 'mimeType', 'fileSize', 'documentHash', 'pageCount', 'sheetCount'];
    const dmErrors = validateUnknownFields(dm, allowed, 'output.documentMetadata');
    outErrors.push(...dmErrors);
    const dmReqErrors = validateRequiredFields(dm, ['documentId', 'fileName', 'mimeType', 'fileSize', 'documentHash'], 'output.documentMetadata');
    outErrors.push(...dmReqErrors);
  }
  
  return { valid: outErrors.length === 0, errors: outErrors, warnings: [], sanitized: outErrors.length === 0 ? outObj : undefined };
}

export function validateAndSanitizeAIOutput(obj: unknown): { valid: boolean; data?: unknown; errors: SchemaValidationError[]; warnings: SchemaValidationWarning[] } {
  const result = validateCarbonAIExtractionOutput(obj);
  if (!result.valid) {
    return { valid: false, errors: result.errors, warnings: result.warnings };
  }
  return { valid: true, data: result.sanitized, errors: [], warnings: result.warnings };
}

export function sanitizeModelOutput(rawOutput: unknown): { valid: boolean; data?: unknown; errors: SchemaValidationError[]; warnings: SchemaValidationWarning[] } {
  let parsed: unknown = rawOutput;
  if (typeof rawOutput === 'string') {
    try {
      parsed = JSON.parse(rawOutput);
    } catch {
      return { valid: false, errors: [{ path: 'root', message: 'Invalid JSON from model', code: 'INVALID_JSON' as const }], warnings: [] };
    }
  }
  
  return validateAndSanitizeAIOutput(parsed);
}