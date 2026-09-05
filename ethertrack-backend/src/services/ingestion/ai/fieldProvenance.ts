import {
  ExtractedField,
  AIExtractedActivity,
  ExtractionMethod,
  ParsedActivityCandidate,
  AIExtractionContext,
} from './types';
import { createHash } from 'crypto';

export interface ProvenanceRecord {
  fieldName: string;
  value: unknown;
  extractedAt: string;
  extractionMethod: ExtractionMethod;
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
  confidence: number;
  normalized: boolean;
  normalizationDetails?: string;
  hash: string;
}

export interface ActivityProvenance {
  activityId: string;
  documentId: string;
  fields: ProvenanceRecord[];
  overallHash: string;
  createdAt: string;
  extractionPipeline: {
    classification: { model: string; version: string; confidence: number };
    extraction: { model: string; version: string; strategy: string };
    reconstruction: { rulesApplied: string[] };
    classification: { model: string; version: string };
    confidenceCalculation: { model: string; version: string };
  };
}

export interface DocumentProvenance {
  documentId: string;
  fileName: string;
  fileHash: string;
  mimeType: string;
  fileSize: number;
  uploadedAt: string;
  uploadedBy: string;
  organizationId: string;
  pages?: PageProvenance[];
  sheets?: SheetProvenance[];
}

export interface PageProvenance {
  pageNumber: number;
  textLength: number;
  hasTables: boolean;
  hasImages: boolean;
  ocrConfidence?: number;
  extractionMethod: ExtractionMethod;
}

export interface SheetProvenance {
  sheetName: string;
  rowCount: number;
  columnCount: number;
  headerRow: number;
  selectedColumns: string[];
}

export interface FieldLineage {
  fieldName: string;
  originalValue: unknown;
  transformations: TransformationStep[];
  finalValue: unknown;
  finalConfidence: number;
}

export interface TransformationStep {
  step: string;
  input: unknown;
  output: unknown;
  rule?: string;
  confidence: number;
  timestamp: string;
}

export class FieldProvenanceTracker {
  private activities: Map<string, ActivityProvenance> = new Map();
  private documents: Map<string, DocumentProvenance> = new Map();
  private fieldLineage: Map<string, FieldLineage> = new Map();

  trackDocumentProvenance(
    documentId: string,
    fileName: string,
    buffer: Buffer,
    mimeType: string,
    uploadedBy: string,
    organizationId: string
  ): DocumentProvenance {
    const fileHash = this.computeFileHash(buffer);

    const provenance: DocumentProvenance = {
      documentId,
      fileName,
      fileHash,
      mimeType,
      fileSize: buffer.length,
      uploadedAt: new Date().toISOString(),
      uploadedBy,
      organizationId,
    };

    this.documents.set(documentId, provenance);
    return provenance;
  }

  trackActivityProvenance(
    activity: AIExtractedActivity,
    documentId: string,
    pipelineInfo: ActivityProvenance['extractionPipeline']
  ): ActivityProvenance {
    const fieldRecords: ProvenanceRecord[] = [];

    for (const [fieldName, field] of Object.entries(activity.reconstructedActivity.fields)) {
      if (!field) continue;

      const record: ProvenanceRecord = {
        fieldName,
        value: field.value,
        extractedAt: new Date().toISOString(),
        extractionMethod: field.extractionMethod,
        source: {
          documentId,
          page: field.source.page,
          sheet: field.source.sheet,
          row: field.source.row,
          column: field.source.column,
          rawText: field.source.rawText,
          boundingBox: field.source.boundingBox,
        },
        confidence: field.confidence,
        normalized: field.normalized,
        normalizationDetails: field.normalizationDetails,
        hash: this.computeFieldHash(fieldName, field.value, field.extractionMethod),
      };

      fieldRecords.push(record);
    }

    // Track derivations
    for (const derivation of activity.reconstructedActivity.derivations) {
      const record: ProvenanceRecord = {
        fieldName: derivation.fieldName,
        value: derivation,
        extractedAt: new Date().toISOString(),
        extractionMethod: 'DERIVED',
        source: {
          documentId,
          rawText: derivation.formula,
        },
        confidence: derivation.confidence,
        normalized: true,
        normalizationDetails: `Derived: ${derivation.formula}`,
        hash: this.computeFieldHash(derivation.fieldName, derivation.formula, 'DERIVED'),
      };

      fieldRecords.push(record);
    }

    const provenance: ActivityProvenance = {
      activityId: activity.activityId,
      documentId,
      fields: fieldRecords,
      overallHash: this.computeOverallHash(fieldRecords),
      createdAt: new Date().toISOString(),
      extractionPipeline: pipelineInfo,
    };

    this.activities.set(activity.activityId, provenance);
    return provenance;
  }

  trackFieldLineage(
    activityId: string,
    fieldName: string,
    originalValue: unknown,
    transformations: TransformationStep[],
    finalValue: unknown,
    finalConfidence: number
  ): FieldLineage {
    const key = `${activityId}:${fieldName}`;

    const lineage: FieldLineage = {
      fieldName,
      originalValue,
      transformations,
      finalValue,
      finalConfidence,
    };

    this.fieldLineage.set(key, lineage);
    return lineage;
  }

  getActivityProvenance(activityId: string): ActivityProvenance | undefined {
    return this.activities.get(activityId);
  }

  getDocumentProvenance(documentId: string): DocumentProvenance | undefined {
    return this.documents.get(documentId);
  }

  getFieldLineage(activityId: string, fieldName: string): FieldLineage | undefined {
    return this.fieldLineage.get(`${activityId}:${fieldName}`);
  }

getAllActivityProvenance(): ActivityProvenance[] {
    return Array.from(this.activities.values());
  }

  // Public method for integrity verification
  verifyIntegrity(activityId: string): { valid: boolean; issues: string[] } {
    const activity = this.activities.get(activityId);
    if (!activity) {
      return { valid: false, issues: ['Activity provenance not found'] };
    }

    const issues: string[] = [];

    for (const field of activity.fields) {
      // Verify hash integrity
      const expectedHash = this.computeFieldHash(field.fieldName, field.value, field.extractionMethod);
      if (field.hash !== expectedHash) {
        issues.push(`Hash mismatch for field ${field.fieldName}`);
      }

      // Check confidence bounds
      if (field.confidence < 0 || field.confidence > 1) {
        issues.push(`Invalid confidence for field ${field.fieldName}: ${field.confidence}`);
      }
    }

    // Verify overall hash
    const expectedOverallHash = this.computeOverallHash(activity.fields);
    if (activity.overallHash !== expectedOverallHash) {
      issues.push('Overall hash mismatch');
    }

    return { valid: issues.length === 0, issues };
  }

  exportProvenanceReport(activityId: string): {
    activity: ActivityProvenance | undefined;
    document: DocumentProvenance | undefined;
    fieldLineage: FieldLineage[];
  } {
    const activity = this.activities.get(activityId);
    const document = activity ? this.documents.get(activity.documentId) : undefined;
    const fieldLineage: FieldLineage[] = [];

    if (activity) {
      for (const field of activity.fields) {
        const lineage = this.fieldLineage.get(`${activityId}:${field.fieldName}`);
        if (lineage) fieldLineage.push(lineage);
      }
    }

    return { activity, document, fieldLineage };
  }

  private computeFileHash(buffer: Buffer): string {
    return createHash('sha256').update(buffer).digest('hex').substring(0, 32);
  }

  private computeFieldHash(fieldName: string, value: unknown, method: ExtractionMethod): string {
    const content = `${fieldName}:${JSON.stringify(value)}:${method}`;
    return createHash('sha256').update(content).digest('hex').substring(0, 16);
  }

  private computeOverallHash(records: ProvenanceRecord[]): string {
    const content = records.map(r => r.hash).sort().join('|');
    return createHash('sha256').update(content).digest('hex').substring(0, 32);
  }
}

export function createProvenanceTracker(): FieldProvenanceTracker {
  return new FieldProvenanceTracker();
}

export function createProvenanceRecord(
  activity: AIExtractedActivity,
  documentId: string
): ActivityProvenance {
  const tracker = new FieldProvenanceTracker();
  return tracker.trackActivityProvenance(activity, documentId, {
    classification: { model: 'documentClassifier', version: '1.0', confidence: 0.9 },
    extraction: { model: 'carbonSemanticExtractor', version: '1.0', strategy: 'HYBRID' },
    reconstruction: { rulesApplied: activity.reconstructedActivity.derivations.map(d => d.fieldName) },
    classification: { model: 'activityClassifier', version: '1.0', confidence: 0.8 },
    confidenceCalculation: { model: 'confidenceEngine', version: '1.0' },
  });
}

export function buildParsedActivityCandidateWithProvenance(
  activity: AIExtractedActivity,
  provenance: ActivityProvenance
): ParsedActivityCandidate {
  const fieldMappings = activity.reconstructedActivity.fields
    ? Object.entries(activity.reconstructedActivity.fields).map(([key, field]) => {
        if (!field) return null;

        const prov = provenance.fields.find(p => p.fieldName === key);
        return {
          sourceField: prov?.source.column || prov?.source.rawText?.substring(0, 50) || key,
          targetField: mapToTargetField(key),
          confidence: field.confidence,
          method: field.extractionMethod.toLowerCase() as 'exact' | 'alias' | 'fuzzy' | 'semantic' | 'ai' | 'derived',
          rawValue: field.value,
        };
      }).filter(Boolean) as ParsedActivityCandidate['fieldMappings']
    : [];

  return {
    ingestionId: provenance.activityId,
    rawRecordId: provenance.documentId,
    activityType: String(activity.reconstructedActivity.fields.activityType?.value || ''),
    quantity: Number(activity.reconstructedActivity.fields.quantity?.value || 0),
    unit: String(activity.reconstructedActivity.fields.unit?.value || ''),
    activityDate: String(activity.reconstructedActivity.fields.activityDate?.value || new Date().toISOString().split('T')[0]),
    scope: (activity.reconstructedActivity.fields.scope?.value as 1 | 2 | 3) || 1,
    ghgpCategory: String(activity.reconstructedActivity.fields.category?.value || ''),
    geography: String(activity.reconstructedActivity.fields.geography?.value || ''),
    region: String(activity.reconstructedActivity.fields.region?.value || ''),
    sector: String(activity.reconstructedActivity.fields.sector?.value || ''),
    facilityId: activity.reconstructedActivity.fields.facility?.value as string,
    assetId: activity.reconstructedActivity.fields.asset?.value as string,
    emissionSourceId: activity.reconstructedActivity.fields.emissionSource?.value as string,
    businessUnitId: activity.reconstructedActivity.fields.businessUnit?.value as string,
    methodologyId: activity.reconstructedActivity.fields.methodologyId?.value as string,
    methodologyVersion: activity.reconstructedActivity.fields.methodologyVersion?.value as string,
    qualityTier: String(activity.reconstructedActivity.fields.qualityTier?.value || 'ESTIMATED'),
    factorCode: activity.reconstructedActivity.fields.factorCode?.value as string,
    factorVersionId: activity.reconstructedActivity.fields.factorVersionId?.value as string,
    calculationMethod: String(activity.reconstructedActivity.fields.calculationMethod?.value || 'ACTIVITY_FACTOR'),
    formulaId: String(activity.reconstructedActivity.fields.formulaId?.value || 'ACTIVITY_FACTOR_V1'),
    formulaVersion: String(activity.reconstructedActivity.fields.formulaVersion?.value || '1.0.0'),
    confidence: {
      score: activity.confidence.overall,
      level: getConfidenceLevel(activity.confidence.overall),
      source: 'AI' as const,
    },
    fieldMappings,
    provenance: {
      source: activity.documentProvenance.documentId || 'ai-extraction',
      documentId: provenance.documentId,
      page: activity.documentProvenance.page,
      sheet: activity.documentProvenance.sheet,
      row: activity.documentProvenance.row,
      rawText: activity.documentProvenance.rawTextSnippet,
      extractionMethod: activity.reconstructedActivity.fields.activityType?.extractionMethod || 'AI',
    },
    reportedCo2e: activity.reconstructedActivity.fields.reportedCo2e?.value as number,
    reportedFactor: activity.reconstructedActivity.fields.reportedFactor?.value as number,
  };
}

function mapToTargetField(sourceField: string): string {
  const mapping: Record<string, string> = {
    activityType: 'activityType',
    quantity: 'quantity',
    unit: 'unit',
    activityDate: 'activityDate',
    scope: 'scope',
    category: 'ghgpCategory',
    geography: 'geography',
    region: 'region',
    sector: 'sector',
    facility: 'facilityId',
    asset: 'assetId',
    emissionSource: 'emissionSourceId',
    businessUnit: 'businessUnitId',
    methodologyId: 'methodologyId',
    methodologyVersion: 'methodologyVersion',
    qualityTier: 'qualityTier',
    factorCode: 'factorCode',
    factorVersionId: 'factorVersionId',
    calculationMethod: 'calculationMethod',
    formulaId: 'formulaId',
    formulaVersion: 'formulaVersion',
    reportedCo2e: 'reportedCo2e',
    reportedFactor: 'reportedFactor',
  };
  return mapping[sourceField] || sourceField;
}

function getConfidenceLevel(score: number): 'HIGH' | 'MEDIUM' | 'LOW' | 'VERY_LOW' {
  if (score >= 0.9) return 'HIGH';
  if (score >= 0.7) return 'MEDIUM';
  if (score >= 0.4) return 'LOW';
  return 'VERY_LOW';
}

export function verifyProvenanceIntegrity(activityId: string, tracker: FieldProvenanceTracker): {
  valid: boolean;
  issues: string[];
} {
  return tracker.verifyIntegrity(activityId);
}

export function auditProvenanceChain(
  activityId: string,
  tracker: FieldProvenanceTracker
): {
  complete: boolean;
  missingFields: string[];
  derivationChain: string[];
} {
  const activity = tracker.getActivityProvenance(activityId);
  if (!activity) {
    return { complete: false, missingFields: ['ALL'], derivationChain: [] };
  }

  const requiredFields = ['activityType', 'quantity', 'unit', 'activityDate'];
  const missingFields = requiredFields.filter(f => !activity.fields.find(p => p.fieldName === f));

  const derivationChain = activity.fields
    .filter(f => f.extractionMethod === 'DERIVED')
    .map(f => `${f.fieldName}: ${f.source.rawText}`);

  return {
    complete: missingFields.length === 0,
    missingFields,
    derivationChain,
  };
}