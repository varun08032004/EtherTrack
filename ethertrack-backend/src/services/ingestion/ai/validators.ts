/**
 * Completeness Validation & Evidence Grounding
 */

import type { Pass1Output, ActivityCandidate, Pass2ExtractionOutput } from './types';

export interface CompletenessValidationResult {
  isComplete: boolean;
  missingCandidates: ActivityCandidate[];
  orphanedExtractions: Pass2ExtractionOutput[];
  duplicates: Array<{ candidateId: string; count: number }>;
  contradictions: Contradiction[];
  fieldCoverage: Record<string, number>;
  criticalFieldsMissing: Array<{ candidateId: string; field: string }>;
  recommendation: 'ACCEPT' | 'RETRY' | 'HUMAN_REVIEW';
  activityCountConsistency?: {
    pass1Count: number;
    pass2Count: number;
    discrepancy: number;
    maxAllowedDiscrepancy: number;
    passed: boolean;
    reason: string;
  };
}

export interface Contradiction {
  field: string;
  candidateId: string;
  values: Array<{ value: any; evidence: string; page?: number }>;
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
}

export function validateCompleteness(
  pass1Output: Pass1Output,
  pass2Outputs: Pass2ExtractionOutput[]
): CompletenessValidationResult {
  const missingCandidates: ActivityCandidate[] = [];
  const orphanedExtractions: Pass2ExtractionOutput[] = [];
  const duplicates: Map<string, number> = new Map();
  const contradictions: Contradiction[] = [];
  const criticalFieldsMissing: Array<{ candidateId: string; field: string }> = [];

  const extractedIds = new Set(pass2Outputs.map(o => o.candidateId));
  for (const candidate of pass1Output.activities) {
    if (!extractedIds.has(candidate.candidateId) && candidate.requiresExtraction) {
      missingCandidates.push(candidate);
    }
  }

  const discoveredIds = new Set(pass1Output.activities.map(a => a.candidateId));
  for (const extraction of pass2Outputs) {
    if (!discoveredIds.has(extraction.candidateId)) {
      orphanedExtractions.push(extraction);
    }
    const count = (duplicates.get(extraction.candidateId) || 0) + 1;
    duplicates.set(extraction.candidateId, count);
  }

  const criticalFields = ['quantity', 'unit', 'activityDate', 'activityType'];
  for (const extraction of pass2Outputs) {
    for (const field of criticalFields) {
      const value = (extraction as any)[field];
      if (!value || value.value === null || value.value === undefined || value.confidence < 0.3) {
        criticalFieldsMissing.push({ candidateId: extraction.candidateId, field });
      }
    }
  }

  const fieldValues: Map<string, Map<string, Array<{ value: any; evidence: string; page?: number }>>> = new Map();
  for (const extraction of pass2Outputs) {
    for (const [fieldName, fieldValue] of Object.entries(extraction)) {
      if (fieldValue && typeof fieldValue === 'object' && 'value' in fieldValue) {
        if (!fieldValues.has(fieldName)) fieldValues.set(fieldName, new Map());
        const activityMap = fieldValues.get(fieldName)!;
        const actType = extraction.activityType;
        if (!activityMap.has(actType)) activityMap.set(actType, []);
        activityMap.get(actType)!.push({
          value: fieldValue.value,
          evidence: fieldValue.evidence,
          page: (fieldValue as any).page
        });
      }
    }
  }

  for (const [fieldName, activityMap] of fieldValues) {
    for (const [actType, values] of activityMap) {
      const uniqueValues = new Set(values.map(v => JSON.stringify(v.value)));
      if (uniqueValues.size > 1) {
        contradictions.push({
          field: fieldName,
          candidateId: actType,
          values,
          severity: ['quantity', 'unit', 'activityType'].includes(fieldName) ? 'HIGH' : 'MEDIUM'
        });
      }
    }
  }

  const fieldCoverage: Record<string, number> = {};
  const allFields = ['quantity', 'unit', 'activityDate', 'supplier', 'facility', 'geography', 'region', 'city', 'scope', 'category'];
  for (const field of allFields) {
    const present = pass2Outputs.filter(o => {
      const v = (o as any)[field];
      return v && v.value !== null && v.value !== undefined && v.confidence > 0.3;
    }).length;
    fieldCoverage[field] = pass2Outputs.length > 0 ? present / pass2Outputs.length : 0;
  }

  const pass1Count = pass1Output.activities.length;
  const pass2Count = pass2Outputs.length;
  const discrepancy = Math.abs(pass1Count - pass2Count);
  const maxAllowedDiscrepancy = 1;
  const passed = discrepancy <= maxAllowedDiscrepancy;

  let activityCountConsistency: CompletenessValidationResult['activityCountConsistency'] = {
    pass1Count,
    pass2Count,
    discrepancy,
    maxAllowedDiscrepancy,
    passed,
    reason: passed
      ? 'Activity count consistent (Pass 1: ' + pass1Count + ', Pass 2: ' + pass2Count + ')'
      : 'Activity count mismatch: Pass 1 discovered ' + pass1Count + ' activities, Pass 2 extracted ' + pass2Count + ' activities (diff: ' + discrepancy + ' > ' + maxAllowedDiscrepancy + ')'
  };

  let recommendation: 'ACCEPT' | 'RETRY' | 'HUMAN_REVIEW' = 'ACCEPT';

  if (!activityCountConsistency.passed) {
    recommendation = 'HUMAN_REVIEW';
  } else if (missingCandidates.length > 0 || orphanedExtractions.length > 0) {
    recommendation = 'RETRY';
  }
  if (contradictions.some(c => c.severity === 'HIGH') || criticalFieldsMissing.length > pass2Outputs.length) {
    recommendation = 'HUMAN_REVIEW';
  }
  if (pass2Outputs.length === 0 && pass1Output.activities.length > 0) {
    recommendation = 'HUMAN_REVIEW';
  }

  return {
    isComplete: missingCandidates.length === 0 && orphanedExtractions.length === 0 && contradictions.length === 0 && criticalFieldsMissing.length === 0 && activityCountConsistency.passed,
    missingCandidates,
    orphanedExtractions,
    duplicates: Array.from(duplicates.entries()).map(([candidateId, count]) => ({ candidateId, count })).filter(d => d.count > 1),
    contradictions,
    fieldCoverage,
    criticalFieldsMissing,
    recommendation,
    activityCountConsistency
  };
}

export interface EvidenceValidationResult {
  isValid: boolean;
  fieldValidations: Array<{
    candidateId: string;
    field: string;
    hasEvidence: boolean;
    evidenceMatches: boolean;
    evidenceText: string;
    sourceText: string;
    confidence: number;
    issues: string[];
  }>;
  unsupportedFields: Array<{ candidateId: string; field: string; reason: string }>;
}

function normalizeForMatching(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\s,\u00A0]+/g, ' ')
    .replace(/[.,;:]+/g, '')
    .replace(/[₹$€£]/g, '')
    .trim();
}

export function validateEvidenceGrounding(
  fullDocumentText: string,
  pass2Outputs: Pass2ExtractionOutput[]
): EvidenceValidationResult {
  const fieldValidations: EvidenceValidationResult['fieldValidations'] = [];
  const unsupportedFields: EvidenceValidationResult['unsupportedFields'] = [];

  const normalizedSource = normalizeForMatching(fullDocumentText);

  for (const extraction of pass2Outputs) {
    const evidenceSpans = extraction.evidenceSpans || [];

    for (const span of evidenceSpans) {
      const normalizedEvidence = normalizeForMatching(span.text);
      const matches = normalizedSource.includes(normalizedEvidence);

      fieldValidations.push({
        candidateId: extraction.candidateId,
        field: span.field,
        hasEvidence: true,
        evidenceMatches: matches,
        evidenceText: span.text,
        sourceText: span.text,
        confidence: matches ? 1.0 : 0.0,
        issues: matches ? [] : ['Evidence text not found in source: "' + span.text.substring(0, 100) + '..."']
      });

      if (!matches) {
        unsupportedFields.push({
          candidateId: extraction.candidateId,
          field: span.field,
          reason: 'Evidence text not found in source document'
        });
      }
    }

    const fieldsToCheck = ['quantity', 'unit', 'activityDate', 'supplier', 'facility', 'geography', 'region', 'city', 'scope', 'category', 'activityType'];
    for (const fieldName of fieldsToCheck) {
      const fieldValue = (extraction as any)[fieldName];
      if (fieldValue && fieldValue.value !== null && fieldValue.value !== undefined) {
        const hasExplicitSpan = evidenceSpans.some(s => s.field === fieldName);
        if (!hasExplicitSpan && fieldValue.evidence) {
          const normalizedEvidence = normalizeForMatching(fieldValue.evidence);
          const matches = normalizedSource.includes(normalizedEvidence);

          fieldValidations.push({
            candidateId: extraction.candidateId,
            field: fieldName,
            hasEvidence: true,
            evidenceMatches: matches,
            evidenceText: fieldValue.evidence,
            sourceText: fieldValue.evidence,
            confidence: matches ? 0.5 : 0.0,
            issues: matches ? [] : ['Implicit evidence not found in source: "' + fieldValue.evidence.substring(0, 100) + '..."']
          });

          if (!matches) {
            unsupportedFields.push({
              candidateId: extraction.candidateId,
              field: fieldName,
              reason: 'Implicit evidence not found in source document'
            });
          }
        } else if (!hasExplicitSpan) {
          unsupportedFields.push({
            candidateId: extraction.candidateId,
            field: fieldName,
            reason: 'No evidence provided for extracted field - HALLUCINATION'
          });

          fieldValidations.push({
            candidateId: extraction.candidateId,
            field: fieldName,
            hasEvidence: false,
            evidenceMatches: false,
            evidenceText: '',
            sourceText: '',
            confidence: 0.0,
            issues: ['NO EVIDENCE PROVIDED - HALLUCINATION DETECTED']
          });
        }
      }
    }
  }

  const isValid = unsupportedFields.length === 0;

  return { isValid, fieldValidations, unsupportedFields };
}

export function detectContradictions(
  pass2Outputs: Pass2ExtractionOutput[]
): Contradiction[] {
  const contradictions: Contradiction[] = [];

  const activityFieldValues: Map<string, Map<string, Array<{ value: any; evidence: string; candidateId: string }>>> = new Map();

  for (const extraction of pass2Outputs) {
    const actType = extraction.activityType;
    if (!activityFieldValues.has(actType)) {
      activityFieldValues.set(actType, new Map());
    }
    const fieldMap = activityFieldValues.get(actType)!;

    for (const [fieldName, fieldValue] of Object.entries(extraction)) {
      if (fieldValue && typeof fieldValue === 'object' && 'value' in fieldValue && fieldValue.value !== null) {
        if (!fieldMap.has(fieldName)) fieldMap.set(fieldName, []);
        fieldMap.get(fieldName)!.push({
          value: fieldValue.value,
          evidence: fieldValue.evidence,
          candidateId: extraction.candidateId
        });
      }
    }
  }

  for (const [actType, fieldMap] of activityFieldValues) {
    for (const [fieldName, values] of fieldMap) {
      const uniqueValues = new Map<string, typeof values[0]>();
      for (const v of values) {
        const key = JSON.stringify(v.value);
        if (!uniqueValues.has(key)) {
          uniqueValues.set(key, v);
        }
      }

      if (uniqueValues.size > 1) {
        const severity = ['quantity', 'unit', 'activityType'].includes(fieldName) ? 'HIGH' : 'MEDIUM';
        contradictions.push({
          field: fieldName,
          candidateId: actType,
          values: Array.from(uniqueValues.values()),
          severity
        });
      }
    }
  }

  return contradictions;
}