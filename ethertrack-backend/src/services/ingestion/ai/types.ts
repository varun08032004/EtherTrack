import { Decimal } from 'decimal.js';

/**
 * ============================================================
 * AI INGESTION DOMAIN - CANONICAL CONTRACTS
 * ============================================================
 * 
 * This file contains the canonical domain contracts for the
 * AI-powered Universal Carbon Document Intelligence Engine.
 * All AI ingestion pathways must conform to these interfaces.
 * 
 * ============================================================
 */

// ============================================================
// DOCUMENT TYPES & CLASSIFICATION
// ============================================================

export type DocumentType =
  | 'ELECTRICITY_BILL'
  | 'FUEL_INVOICE'
  | 'PURCHASE_INVOICE'
  | 'FREIGHT_INVOICE'
  | 'WASTE_MANIFEST'
  | 'TRAVEL_DOCUMENT'
  | 'PRODUCTION_REPORT'
  | 'ERP_EXPORT'
  | 'BANK_STATEMENT'
  | 'UNKNOWN'
  | 'MULTI_ACTIVITY_DOCUMENT';

export type ExtractionStrategy =
  | 'TEXT'
  | 'TABLE'
  | 'OCR'
  | 'MULTIMODAL'
  | 'HYBRID'
  | 'STRUCTURED_FILE';

export type ExtractionMethod =
  | 'OCR'
  | 'TEXT'
  | 'TABLE'
  | 'RULE'
  | 'AI'
  | 'DERIVED'
  | 'USER_CONFIRMED';

export type ConfidenceBand =
  | 'AUTO_APPROVE'
  | 'HIGH_CONFIDENCE'
  | 'REVIEW_RECOMMENDED'
  | 'MANUAL_REVIEW_REQUIRED'
  | 'REJECT';

export type ReviewReason =
  | 'LOW_CONFIDENCE'
  | 'AMBIGUOUS_ACTIVITY'
  | 'MISSING_QUANTITY'
  | 'MISSING_UNIT'
  | 'UNIT_INCOMPATIBLE'
  | 'ANOMALY_DETECTED'
  | 'DUPLICATE_SUSPECTED'
  | 'MISSING_DATE'
  | 'AMBIGUOUS_DATE'
  | 'MISSING_GEOGRAPHY';

export type DuplicateClassification =
  | 'EXACT_DUPLICATE'
  | 'LIKELY_DUPLICATE'
  | 'POSSIBLE_DUPLICATE'
  | 'UNIQUE'
  | 'LEGITIMATE_RECURRING';

export type AnomalyType =
  | 'QUANTITY_ANOMALY'
  | 'UNIT_ANOMALY'
  | 'DATE_ANOMALY'
  | 'ARITHMETIC_ANOMALY'
  | 'DUPLICATE_ANOMALY'
  | 'OCR_ANOMALY'
  | 'OUT_OF_RANGE'
  | 'MISSING_CRITICAL_FIELD';

// ============================================================
// TRUST LEVELS - Formal trust boundary classification
// ============================================================

export type TrustLevel =
  | 'UNTRUSTED_SOURCE'    // Raw document/OCR/API input - never trusted
  | 'EXTRACTED'           // Directly extracted from evidence (regex, OCR)
  | 'INFERRED'            // Derived from context (unit norm, date parsing, classification)
  | 'VALIDATED'           // Passed deterministic validation (ranges, compatibility)
  | 'CANONICAL'           // Normalized to EtherTrack taxonomy (codes, units, scopes)
  | 'AUTHORITATIVE';      // Only canonical accounting services produce this

export interface TrustMetadata {
  trustLevel: TrustLevel;
  sourceFields?: string[];        // Fields this value was derived from
  inferenceReason?: string;       // Why this was inferred (not extracted)
  confidence: number;             // 0-1 confidence in this value
  validatedAt?: string;           // When it passed validation
  validatedBy?: string;           // Service that validated it
}

export function isTrustedForAccounting(trustLevel: TrustLevel): boolean {
  return trustLevel === 'CANONICAL' || trustLevel === 'AUTHORITATIVE';
}

export function isUntrustedSource(trustLevel: TrustLevel): boolean {
  return trustLevel === 'UNTRUSTED_SOURCE' || trustLevel === 'EXTRACTED' || trustLevel === 'INFERRED';
}

export function trustLevelPrecedence(a: TrustLevel, b: TrustLevel): TrustLevel {
  const order: TrustLevel[] = ['UNTRUSTED_SOURCE', 'EXTRACTED', 'INFERRED', 'VALIDATED', 'CANONICAL', 'AUTHORITATIVE'];
  const idxA = order.indexOf(a);
  const idxB = order.indexOf(b);
  return idxA > idxB ? a : b;
}

export type DocumentSource =
  | 'PDF'
  | 'SCANNED_PDF'
  | 'IMAGE'
  | 'CSV'
  | 'XLS'
  | 'XLSX'
  | 'JSON'
  | 'ERP_EXPORT'
  | 'NATURAL_LANGUAGE'
  | 'EMAIL'
  | 'UNKNOWN';

export type AIGenerationStatus =
  | 'PENDING'
  | 'CLASSIFYING'
  | 'EXTRACTING'
  | 'RECONSTRUCTING'
  | 'VALIDATING'
  | 'COMPLETED'
  | 'FAILED'
  | 'REQUIRES_REVIEW';

export interface DocumentClassification {
  documentType: DocumentType;
  confidence: number;
  alternativeTypes: {
    documentType: DocumentType;
    confidence: number;
  }[];

  reasoning: string[];

  detectedSignals: string[];
  negativeSignals: string[];
  ambiguity: 'none' | 'low' | 'high';
  ambiguityMargin?: number;

  extractionStrategy: ExtractionStrategy;
}

export interface ExtractedField<T = unknown> {
  value: T;

  confidence: number;

  source: {
    documentId?: string;
    page?: number;
    sheet?: string;
    row?: number;
    column?: string;

    rawText?: string;

    boundingBox?: {
      x: number;
      y: number;
      width: number;
      height: number;
    };
  };

  extractionMethod: ExtractionMethod;
  normalized: boolean;
  normalizationDetails?: string;

  // Trust boundary metadata
  trustMetadata?: {
    trustLevel: TrustLevel;
    sourceFields?: string[];
    inferenceReason?: string;
    validatedAt?: string;
    validatedBy?: string;
  };
}

export interface FieldDerivation {
  fieldName: string;
  derivedFrom: string[];
  formula: string;
  confidence: number;
}

export interface ReconstructedActivity {
  fields: {
    activityType?: ExtractedField;
    quantity?: ExtractedField;
    unit?: ExtractedField;
    activityDate?: ExtractedField;
    geography?: ExtractedField;
    region?: ExtractedField;
    sector?: ExtractedField;
    scope?: ExtractedField;
    category?: ExtractedField;
    facility?: ExtractedField;
    asset?: ExtractedField;
    emissionSource?: ExtractedField;
    businessUnit?: ExtractedField;
    methodologyId?: ExtractedField;
    methodologyVersion?: ExtractedField;
    qualityTier?: ExtractedField;
    factorCode?: ExtractedField;
    factorVersionId?: ExtractedField;
    calculationMethod?: ExtractedField;
    formulaId?: ExtractedField;
    formulaVersion?: ExtractedField;
    reportedCo2e?: ExtractedField;
    reportedFactor?: ExtractedField;
  };

  completenessScore: number;

  missingRequiredFields: string[];

  derivations: FieldDerivation[];

  readyForCalculation: boolean;

  // Trust boundary: overall validation status
  validationStatus?: {
    status: 'PENDING' | 'VALIDATED' | 'FAILED';
    validatedFields: string[];
    failedFields: string[];
    criticalFieldMissing: boolean;
    validatedAt?: string;
    validatedBy?: string;
  };
}

export interface AIExtractedActivity {
  activityId: string;
  reconstructedActivity: ReconstructedActivity;
  documentProvenance: {
    documentId: string;
    page?: number;
    sheet?: string;
    row?: number;
    lineItemIndex?: number;
    rawTextSnippet?: string;
  };
  confidence: CarbonExtractionConfidence;
  classification: {
    activityType: string;
    scope: 1 | 2 | 3;
    category: string;
    confidence: number;
    alternatives: { activityType: string; confidence: number }[];
  };
  anomalies: AIExtractionWarning[];
  reportedEmissionComparison?: ReportedEmissionComparison;

  // Trust boundary: source claims from document (never authoritative)
  sourceClaims?: {
    reportedCo2e?: { value: string; unit: string; rawText: string };
    reportedFactor?: { value: string; unit: string; rawText: string };
    reportedMethodology?: string;
    rawText: string;
  };

  // Trust boundary: overall trust assessment
  trustAssessment?: {
    overallTrustLevel: TrustLevel;
    hasAuthoritativeFields: boolean;
    criticalFieldsTrustLevel: Record<string, TrustLevel>;
    requiresReview: boolean;
  };
}

export interface CarbonExtractionConfidence {
  documentClassification: number;
  textExtraction: number;
  quantityExtraction: number;
  unitDetection: number;
  activityClassification: number;
  temporalResolution: number;
  geographyResolution: number;
  hierarchyResolution: number;
  overall: number;
  confidenceBand: ConfidenceBand;
  criticalFieldWeights: Record<string, number>;
}

export interface ReportedEmissionComparison {
  reportedValue: string;
  reportedUnit: string;
  calculatedValue?: string;
  calculatedUnit?: string;
  variancePct?: number;
  status: 'MATCH' | 'MINOR_VARIANCE' | 'SIGNIFICANT_VARIANCE' | 'NOT_CALCULATED';
}

export interface AIExtractionWarning {
  code: string;
  message: string;
  severity: 'INFO' | 'WARNING' | 'ERROR' | 'CRITICAL';
  field?: string;
  rawValue?: unknown;
  suggestion?: string;
  anomalyType?: AnomalyType;
}

export interface UnresolvedAmbiguity {
  field: string;
  possibleValues: { value: unknown; confidence: number }[];
  reason: string;
}

export interface CarbonAIExtractionOutput {
  documentClassification: DocumentClassification;
  activities: AIExtractedActivity[];
  confidence: CarbonExtractionConfidence;
  warnings: AIExtractionWarning[];
  unresolvedAmbiguities: UnresolvedAmbiguity[];
  documentMetadata: {
    documentId: string;
    fileName: string;
    mimeType: string;
    fileSize: number;
    documentHash: string;
    pageCount?: number;
    sheetCount?: number;
  };
}

export interface IngestionReviewItem {
  ingestionId: string;
  candidateId: string;
  reason: ReviewReason;
  extractedData: AIExtractedActivity;
  suggestedCorrections: SuggestedCorrection[];
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  createdAt: string;
  assignedTo?: string;
  status: 'PENDING' | 'IN_REVIEW' | 'RESOLVED' | 'REJECTED';
  resolution?: {
    correctedData: Partial<AIExtractedActivity>;
    resolvedBy: string;
    resolvedAt: string;
    notes?: string;
  };
}

export interface SuggestedCorrection {
  field: string;
  currentValue: unknown;
  suggestedValue: unknown;
  confidence: number;
  reason: string;
}

export interface DuplicateDetectionResult {
  classification: DuplicateClassification;
  matchedDocuments: {
    documentId: string;
    matchScore: number;
    matchReasons: string[];
  }[];
  recommendation: 'REJECT' | 'FLAG_FOR_REVIEW' | 'ALLOW';
}

export interface AnomalyDetectionResult {
  anomalies: AIExtractionWarning[];
  hasCriticalAnomalies: boolean;
}

export interface OrganizationSemanticMapping {
  organizationId: string;
  sourcePattern: string;
  canonicalMeaning: string;
  confidence: number;
  approvalStatus: 'SUGGESTED' | 'USER_CONFIRMED' | 'SYSTEM_VALIDATED';
  usageCount: number;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

export interface NaturalLanguageParsingResult {
  activities: {
    activityType: string;
    quantity?: number;
    unit?: string;
    period?: { start: string; end: string };
    facilityReference?: string;
    geography?: string;
    scope?: 1 | 2 | 3;
    confidence: number;
  }[];
  unresolvedReferences: string[];
  confidence: number;
}

export interface AIDocumentJob {
  jobId: string;
  organizationId: string;
  userId: string;
  documentId: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  status: AIGenerationStatus;
  documentClassification?: DocumentClassification;
  extractionOutput?: CarbonAIExtractionOutput;
  ingestionResults?: {
    totalCandidates: number;
    successfulIngestions: number;
    failedIngestions: number;
    reviewItems: IngestionReviewItem[];
  };
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  error?: string;
  metadata?: Record<string, unknown>;
}

export interface AIExtractionContext {
  organizationId: string;
  userId: string;
  organizationSemanticMappings?: OrganizationSemanticMapping[];
  facilityRegistry?: { id: string; name: string; location: string }[];
  assetRegistry?: { id: string; name: string; facilityId: string }[];
  emissionSourceRegistry?: { id: string; name: string; facilityId: string }[];
  businessUnits?: { id: string; name: string }[];
  reportingPeriod?: { periodId: string; startDate: string; endDate: string };
  defaultScope?: 1 | 2 | 3;
  defaultMethodology?: string;
  defaultQualityTier?: string;
}

export interface ParsedActivityCandidate {
  ingestionId: string;
  rawRecordId: string;
  activityType: string;
  quantity: number;
  unit: string;
  activityDate: string;
  scope: 1 | 2 | 3;
  ghgpCategory?: string;
  geography?: string;
  region?: string;
  sector?: string;
  facilityId?: string;
  assetId?: string;
  emissionSourceId?: string;
  businessUnitId?: string;
  methodologyId?: string;
  methodologyVersion?: string;
  qualityTier?: string;
  factorCode?: string;
  factorVersionId?: string;
  calculationMethod?: string;
  formulaId?: string;
  formulaVersion?: string;
  confidence: {
    score: number;
    level: 'HIGH' | 'MEDIUM' | 'LOW' | 'VERY_LOW';
    source: 'EXACT' | 'HIGH' | 'MEDIUM' | 'LOW' | 'AI' | 'USER';
  };
  fieldMappings: {
    sourceField: string;
    targetField: string;
    confidence: number;
    method: 'exact' | 'alias' | 'fuzzy' | 'semantic' | 'ai' | 'derived';
    rawValue: unknown;
  }[];
  provenance: {
    source: string;
    documentId?: string;
    page?: number;
    sheet?: string;
    row?: number;
    rawText?: string;
    extractionMethod: ExtractionMethod;
  };
  reportedCo2e?: number;
  reportedFactor?: number;
}

// ============================================================
// TRUST BOUNDARY: PROTECTED FIELDS & VALIDATION
// ============================================================

/**
 * Fields that AI must NEVER authoritatively determine.
 * These are exclusively determined by authoritative services.
 */
export const PROTECTED_AUTHORITATIVE_FIELDS = [
  'emissionFactor',
  'factorVersion',
  'factorVersionId',
  'methodologyVersion',
  'formulaVersion',
  'calculationEngineVersion',
  'canonicalCO2e',
  'calculationHash',
  'calculationStatus',
  'inputHash',
  'activityType', // canonical activity type from taxonomy
] as const;

/**
 * Critical fields that must be present for calculation.
 * If missing, activity MUST be routed for review (not calculated).
 */
export const CRITICAL_REQUIRED_FIELDS = [
  'activityType',
  'quantity',
  'unit',
  'activityDate',
  'scope',
] as const;

/**
 * Fields that AI may extract but must be validated before use.
 * These are treated as source claims unless independently validated.
 */
export const AI_EXTRACTED_FIELDS = [
  'reportedCo2e',
  'reportedFactor',
  'reportedMethodology',
  'reportedFactorCode',
  'reportedFactorVersion',
] as const;

export type ValidationSeverity = 'INFO' | 'WARNING' | 'ERROR' | 'CRITICAL';

export interface FieldValidationResult {
  field: string;
  trustLevel: TrustLevel;
  severity: ValidationSeverity;
  message: string;
  passed: boolean;
  expectedType?: string;
  actualType?: string;
  expectedRange?: [number, number];
  actualValue?: unknown;
}

export interface ValidationResult {
  passed: boolean;
  fieldResults: FieldValidationResult[];
  criticalFailures: string[];
  warnings: string[];
  trustLevel: TrustLevel;
  readyForCanonicalPipeline: boolean;
}

export const VALIDATION_RULES = {
  quantity: { min: 0, max: 1e15, allowNegative: false },
  unit: { mustMatchActivity: true, mustBeCompatible: true },
  activityDate: { maxFutureDays: 30, maxPastYears: 10 },
  activityType: { mustBeCanonical: true },
} as const;

export { Decimal } from 'decimal.js';