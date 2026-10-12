/**
 * Carbon AI Gold Dataset Schema v2.0
 * 
 * Ground truth annotation schema for enterprise carbon document benchmarking.
 * Every example must have complete ground truth for rigorous evaluation.
 */

export interface GoldExample {
  // Metadata
  id: string;
  version: string;
  split: 'train' | 'validation' | 'test' | 'holdout';
  source: 'real' | 'synthetic' | 'adversarial';
  templateId?: string;
  difficulty: 'easy' | 'medium' | 'hard' | 'expert';
  tags: string[];

  // Document-level ground truth
  document: DocumentGroundTruth;

  // Activity-level ground truth (one per carbon-relevant activity)
  activities: ActivityGroundTruth[];

  // Expected factor matching attributes (for factor retrieval evaluation)
  expectedFactorAttributes?: FactorAttributes[];
}

export interface DocumentGroundTruth {
  documentType: DocumentType;
  carbonRelevant: boolean;
  supplier: string | null;
  organization: string | null;
  facility: string | null;
  invoiceNumber: string | null;
  documentDate: string | null; // ISO 8601
  billingPeriodStart: string | null; // ISO 8601
  billingPeriodEnd: string | null; // ISO 8601
  currency: string | null;
  totalAmount: number | null;
  language: string;
  numberFormat: 'indian' | 'western' | 'mixed';
  hasGST: boolean;
  hasHSN: boolean;
  pageCount: number;
  isMultiActivity: boolean;
}

export interface ActivityGroundTruth {
  activityId: string;
  rawText: string; // Exact text span from document
  
  // Canonical activity
  canonicalActivity: string; // e.g., 'GRID_ELECTRICITY', 'DIESEL_COMBUSTION'
  activitySubtype: string | null;
  
  // Scope & Category
  scope: 1 | 2 | 3;
  scopeCategory: string; // GHG Protocol category name
  
  // Quantity & Unit (raw from document)
  rawQuantity: string; // Exact string from document
  rawUnit: string; // Exact string from document
  
  // Normalized quantity & unit
  canonicalQuantity: number;
  canonicalUnit: string; // Canonical unit (kWh, L, kg, tonne, km, etc.)
  
  // Date
  activityDate: string | null; // ISO 8601
  
  // Geography
  geography: string; // ISO 3166-1 alpha-2 (e.g., 'IN')
  region: string | null; // State/province
  city: string | null;
  
  // Supplier/Facility
  supplier: string | null;
  facility: string | null;
  
  // Evidence
  evidenceSpan: EvidenceSpan;
  
  // Confidence (human-annotated expected confidence)
  expectedConfidence: number; // 0-1
  
  // Quality flags
  isAmbiguous: boolean;
  hasContradiction: boolean;
  isOCRNoise: boolean;
}

export interface EvidenceSpan {
  startChar: number;
  endChar: number;
  snippet: string;
  page?: number;
  lineItemIndex?: number;
  tableRow?: number;
  tableCol?: number;
}

export interface FactorAttributes {
  activity: string;
  fuelType?: string;
  geography: string;
  unit: string;
  technology?: string;
  supplier?: string;
  date: string; // ISO 8601
  expectedFactorCode?: string;
  expectedFactorVersion?: string;
}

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

export interface GoldDataset {
  version: string;
  createdAt: string;
  description: string;
  examples: GoldExample[];
  splits: DatasetSplits;
  statistics: DatasetStatistics;
}

export interface DatasetSplits {
  train: string[];
  validation: string[];
  test: string[];
  holdout: string[];
}

export interface DatasetStatistics {
  totalExamples: number;
  totalActivities: number;
  byDocumentType: Record<DocumentType, number>;
  byScope: Record<number, number>;
  byDifficulty: Record<string, number>;
  bySource: Record<string, number>;
  multiActivityExamples: number;
  avgActivitiesPerDoc: number;
  unitDistribution: Record<string, number>;
  supplierDistribution: Record<string, number>;
  geographyDistribution: Record<string, number>;
}

export interface BenchmarkResult {
  datasetVersion: string;
  model: string;
  promptVersion: string;
  timestamp: string;
  split: 'train' | 'validation' | 'test' | 'holdout';
  
  // Document classification
  documentClassification: ClassificationMetrics;
  
  // Activity extraction
  activityExtraction: ExtractionMetrics;
  
  // Field-level accuracy
  fieldAccuracy: FieldAccuracyMetrics;
  
  // Multi-activity
  multiActivity: MultiActivityMetrics;
  
  // Confidence calibration
  calibration: CalibrationMetrics;
  
  // Factor retrieval
  factorRetrieval: FactorRetrievalMetrics;
  
  // Cost & Latency
  costLatency: CostLatencyMetrics;
  
  // Error taxonomy
  errorTaxonomy: ErrorTaxonomy;
  
  // Per-example results
  perExample: PerExampleResult[];
}

export interface ClassificationMetrics {
  accuracy: number;
  macroF1: number;
  weightedF1: number;
  perClass: Record<string, { precision: number; recall: number; f1: number; support: number }>;
  confusionMatrix: number[][];
  classLabels: string[];
}

export interface ExtractionMetrics {
  activityPrecision: number;
  activityRecall: number;
  activityF1: number;
  activitiesPresent: number;
  activitiesExtracted: number;
  missedActivities: number;
  falseActivities: number;
  byDifficulty: Record<string, { precision: number; recall: number; f1: number }>;
}

export interface FieldAccuracyMetrics {
  quantity: NumericAccuracy;
  unit: UnitAccuracy;
  date: DateAccuracy;
  supplier: CategoricalAccuracy;
  facility: CategoricalAccuracy;
  scope: CategoricalAccuracy;
  category: CategoricalAccuracy;
  activity: CategoricalAccuracy;
}

export interface NumericAccuracy {
  exactMatch: number; // % exact match after normalization
  mae: number; // Mean Absolute Error
  mape: number; // Mean Absolute Percentage Error
  within1Percent: number;
  within5Percent: number;
  byMagnitude: Record<string, { exact: number; mae: number }>;
}

export interface UnitAccuracy {
  exactMatch: number;
  dimensionallyValid: number;
  canonicalMatch: number;
  confusionMatrix: Record<string, Record<string, number>>;
}

export interface DateAccuracy {
  exactMatch: number;
  within1Day: number;
  within7Days: number;
  parseable: number;
}

export interface CategoricalAccuracy {
  accuracy: number;
  macroF1: number;
  confusionMatrix: Record<string, Record<string, number>>;
}

export interface MultiActivityMetrics {
  recall: number;
  precision: number;
  f1: number;
  documentsWithMultiple: number;
  allActivitiesFound: number;
  partialMatches: number;
  completeMisses: number;
}

export interface CalibrationMetrics {
  ece: number; // Expected Calibration Error
  brierScore: number;
  reliability: Array<{ bin: string; predicted: number; actual: number; count: number }>;
  autoAcceptPrecision: number;
  reviewRate: number;
  falseAcceptRate: number;
  falseRejectRate: number;
}

export interface FactorRetrievalMetrics {
  top1Accuracy: number;
  top3Recall: number;
  top5Recall: number;
  unresolvedRate: number;
  wrongFactorRate: number;
  byActivity: Record<string, { top1: number; top3: number }>;
}

export interface CostLatencyMetrics {
  avgLatencyMs: number;
  p50LatencyMs: number;
  p95LatencyMs: number;
  p99LatencyMs: number;
  avgCostUsd: number;
  avgInputTokens: number;
  avgOutputTokens: number;
  costPerActivity: number;
  costPerAcceptedActivity: number;
}

export interface ErrorTaxonomy {
  WRONG_ACTIVITY: number;
  MISSED_ACTIVITY: number;
  WRONG_QUANTITY: number;
  WRONG_UNIT: number;
  WRONG_DATE: number;
  WRONG_SCOPE: number;
  WRONG_CATEGORY: number;
  WRONG_SUPPLIER: number;
  WRONG_FACILITY: number;
  HALLUCINATION: number;
  OCR_ERROR: number;
  AMBIGUITY: number;
  DOCUMENT_LAYOUT_FAILURE: number;
  MULTI_ACTIVITY_FAILURE: number;
  DUPLICATE_FAILURE: number;
  ANOMALY_FAILURE: number;
  FACTOR_RETRIEVAL_FAILURE: number;
  OTHER: number;
}

export interface PerExampleResult {
  exampleId: string;
  documentType: { predicted: string; expected: string; correct: boolean };
  activities: Array<{
    activityId: string;
    matched: boolean;
    fieldAccuracy: Record<string, boolean>;
    confidence: { predicted: number; expected: number };
    errors: string[];
  }>;
  overallConfidence: number;
  latencyMs: number;
  tokens: number;
  costUsd: number;
  routingDecision: string;
}