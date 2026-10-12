export interface FileIngestionJob {
  jobId: string;
  organizationId: string;
  fileName: string;
  fileHash: string;
  fileSize: number;
  mimeType: string;
  sourceType: 'CSV' | 'EXCEL';
  status: FileIngestionStatus;
  totalRows: number;
  successfulRows: number;
  failedRows: number;
  warningRows: number;
  sheets: SheetDiscoveryResult[];
  createdAt: string;
  completedAt?: string;
  createdBy: string;
  metadata?: Record<string, unknown>;
}

export type FileIngestionStatus = 
  | 'UPLOADING'
  | 'PARSING'
  | 'SHEET_DISCOVERY'
  | 'COLUMN_MAPPING'
  | 'VALIDATING'
  | 'INGESTING'
  | 'COMPLETED'
  | 'PARTIAL_SUCCESS'
  | 'FAILED';

export interface SheetDiscoveryResult {
  sheetName: string;
  sheetIndex: number;
  rowCount: number;
  columnCount: number;
  headerRowIndex: number;
  headers: string[];
  activityLikelihood: number; // 0-100
  isSelected: boolean;
  sampleRows: Record<string, unknown>[];
}

export interface ColumnMapping {
  sourceColumn: string;
  targetField: TargetField;
  confidence: number; // 0-1
  method: 'exact' | 'alias' | 'fuzzy' | 'semantic';
  sampleValues: string[];
  warnings: string[];
}

export type TargetField = 
  | 'activityType'
  | 'quantity'
  | 'unit'
  | 'activityDate'
  | 'scope'
  | 'category'
  | 'facility'
  | 'asset'
  | 'emissionSource'
  | 'businessUnit'
  | 'geography'
  | 'region'
  | 'sector'
  | 'co2e'
  | 'factorCode'
  | 'factorVersionId'
  | 'methodologyId'
  | 'methodologyVersion'
  | 'qualityTier'
  | 'calculationMethod'
  | 'formulaId'
  | 'formulaVersion'
  | 'metadata'
  | 'ignored';

export interface ParsedRow {
  rowNumber: number;
  sheetName: string;
  rawData: Record<string, unknown>;
  mappedData: Record<TargetField, unknown>;
  activityCandidates: ActivityCandidate[];
  errors: RowError[];
  warnings: RowWarning[];
  status: 'VALID' | 'INVALID' | 'WARNING';
}

export interface ActivityCandidate {
  activityType: string;
  confidence: number;
  matchedAlias: string;
  alternatives: { activityType: string; confidence: number }[];
}

export interface RowError {
  field: TargetField;
  code: string;
  message: string;
  severity: 'ERROR' | 'WARNING';
  rawValue: unknown;
}

export interface RowWarning {
  field: TargetField;
  code: string;
  message: string;
  rawValue: unknown;
}

export type RowProcessingStatus = 
  | 'PARSED'
  | 'VALIDATED'
  | 'REVIEW_REQUIRED'
  | 'REJECTED'
  | 'CALCULATED'
  | 'FAILED';

export interface RowProcessingError {
  code: string;
  message: string;
  field?: string;
  severity: 'ERROR' | 'WARNING';
  stage: 'PARSING' | 'VALIDATION' | 'NORMALIZATION' | 'FACTOR_RESOLUTION' | 'CALCULATION' | 'PERSISTENCE' | 'DUPLICATE_CHECK' | 'SECURITY' | 'UNKNOWN';
  severity: 'ERROR' | 'WARNING';
  suggestedResolution?: string;
  metadata?: Record<string, any>;
}

export interface RowProcessingWarning {
  code: string;
  message: string;
  field?: string;
  stage: 'PARSING' | 'VALIDATION' | 'NORMALIZATION' | 'FACTOR_RESOLUTION' | 'CALCULATION' | 'PERSISTENCE' | 'DUPLICATE_CHECK' | 'SECURITY' | 'UNKNOWN';
  metadata?: Record<string, any>;
}

export interface RowProcessingResult {
  jobId: string;
  rowId: string;
  rowNumber: number;
  sheetName: string;
  sourceFileName: string;
  sourceFileHash: string;
  ingestionSource: 'CSV' | 'EXCEL';
  originalRawRow: Record<string, unknown>;
  parsedFields: Record<string, unknown>;
  normalizedActivity: any | null;
  calculationId: string | null;
  status: RowProcessingStatus;
  errors: RowProcessingError[];
  warnings: RowProcessingWarning[];
  reviewReasons: string[];
  provenance: {
    fileHash: string;
    rowNumber: number;
    sheetName: string;
    parsedAt: string;
    normalizedAt?: string;
    calculatedAt?: string;
    reviewedAt?: string;
  };
  timestamps: {
    parsedAt: string;
    validatedAt?: string;
    normalizedAt?: string;
    calculatedAt?: string;
    reviewedAt?: string;
    completedAt: string;
  };
}

export interface FileIngestionResult {
  jobId: string;
  totalRows: number;
  processedRows: number;
  calculatedRows: number;
  reviewRequiredRows: number;
  rejectedRows: number;
  failedRows: number;
  warningRows: number;
  results: ParsedRow[];
  rowResults: RowProcessingResult[];
  ingestionJob: FileIngestionJob;
  calculationResults: any[];
}

export interface ParsedQuantityUnit {
  quantity: number | null;
  unit: string | null;
  originalValue: string;
  confidence: number;
}

export interface ParsedDate {
  date: string | null; // ISO format YYYY-MM-DD
  originalValue: string;
  format: string;
  ambiguous: boolean;
  confidence: number;
}

export const TARGET_FIELD_ALIASES: Record<TargetField, string[]> = {
  activityType: [
    'activity', 'activity_type', 'activity type', 'source', 'emission source',
    'fuel type', 'energy source', 'description', 'particulars',
    'activity name', 'item', 'consumption type'
  ],
  quantity: [
    'quantity', 'qty', 'amount', 'consumption', 'usage', 'value', 'volume',
    'units consumed', 'quantity used', 'consumption quantity', 'rate'
  ],
  unit: [
    'unit', 'uom', 'units', 'measurement unit', 'unit of measure', 'unit_of_measure'
  ],
  activityDate: [
    'date', 'activity date', 'transaction date', 'billing date', 'invoice date',
    'period', 'month', 'year', 'activity_date', 'emission date'
  ],
  scope: [
    'scope', 'ghg scope', 'ghgp scope', 'scope 1/2/3'
  ],
  category: [
    'category', 'ghgp category', 'ghgp_category', 'activity subtype', 'subcategory'
  ],
  facility: [
    'facility', 'site', 'location', 'plant', 'office', 'branch', 'factory',
    'facility name', 'site name', 'location name', 'supplier'
  ],
  asset: [
    'asset', 'asset name', 'equipment', 'asset_id'
  ],
  emissionSource: [
    'emission source', 'emission_source', 'source id', 'source_id'
  ],
  businessUnit: [
    'business unit', 'business_unit', 'bu', 'division', 'department',
    'business unit name'
  ],
  geography: [
    'country', 'geography', 'nation', 'country code'
  ],
  region: [
    'region', 'state', 'province', 'county', 'district', 'area'
  ],
  sector: [
    'sector', 'industry', 'sector name'
  ],
  co2e: [
    'co2e', 'co₂e', 'emissions', 'carbon emissions', 'carbon footprint',
    'tco2e', 'kgco2e', 'co2e (t)', 'co2e (kg)'
  ],
  factorCode: [
    'factor code', 'factor_code', 'emission factor code', 'ef code'
  ],
  factorVersionId: [
    'factor version id', 'factor_version_id', 'factor version', 'ef version'
  ],
  methodologyId: [
    'methodology', 'methodology id', 'methodology_id', 'method'
  ],
  methodologyVersion: [
    'methodology version', 'methodology_version', 'method version'
  ],
  qualityTier: [
    'quality tier', 'quality_tier', 'quality', 'data quality', 'tier'
  ],
  calculationMethod: [
    'calculation method', 'calculation_method', 'method', 'calc method'
  ],
  formulaId: [
    'formula id', 'formula_id', 'formula'
  ],
  formulaVersion: [
    'formula version', 'formula_version'
  ],
  metadata: [
    'metadata', 'meta', 'extra', 'extra data', 'notes', 'comments'
  ],
  ignored: []
};