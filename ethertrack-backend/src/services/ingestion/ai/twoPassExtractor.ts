/**
 * Two-Pass Carbon Activity Extraction
 * 
 * Pass 1: Structural Activity Discovery - Identifies activity candidates with evidence spans
 * Pass 2: Per-Activity Extraction - Dedicated extraction for each candidate
 * Validation: Completeness check, evidence grounding, contradiction detection
 */

import { discoverActivitiesPass1 } from './pass1Extractor';
import { extractActivityPass2 } from './pass2Extractor';
import { validateCompleteness, validateEvidenceGrounding, detectContradictions } from './validators';
import type { AIExtractionContext, DocumentClassification, AIExtractedActivity, Pass1Output, Pass2ExtractionOutput, ActivityCandidate } from './types';

export interface TwoPassExtractionOptions {
  enablePass1Discovery: boolean;
  enablePass2Extraction: boolean;
  enableValidation: boolean;
  enableRetry: boolean;
  maxRetries: number;
  retryOnIncomplete: boolean;
}

export interface TwoPassExtractionResult {
  pass1: Pass1Output;
  pass2: Pass2ExtractionOutput[];
  validation: CompletenessValidationResult;
  evidenceValidation: EvidenceValidationResult;
  contradictions: Contradiction[];
  finalActivities: AIExtractedActivity[];
  metadata: {
    totalLatencyMs: number;
    pass1LatencyMs: number;
    pass2LatencyMs: number;
    totalTokens: number;
    pass1Tokens: number;
    pass2Tokens: number;
    retryCount: number;
    timestamp: string;
  };
}

const DEFAULT_OPTIONS = {
  enablePass1Discovery: true,
  enablePass2Extraction: true,
  enableValidation: true,
  enableRetry: true,
  maxRetries: 1,
  retryOnIncomplete: true,
};

export class TwoPassExtractor {
  private options: typeof DEFAULT_OPTIONS;

  constructor(options: Partial<typeof DEFAULT_OPTIONS> = {}) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
  }

  async extract(
    textContent: string,
    classification: DocumentClassification,
    context: AIExtractionContext
  ): Promise<TwoPassExtractionResult> {
    const startTime = Date.now();
    let pass1Latency = 0;
    let pass2Latency = 0;
    let totalTokens = 0;
    let retryCount = 0;

    let pass1Output: Pass1Output;
    if (this.options.enablePass1Discovery) {
      const p1Start = Date.now();
      pass1Output = await discoverActivitiesPass1(textContent, classification, context);
      pass1Latency = Date.now() - p1Start;
      totalTokens += (pass1Output as any).telemetry?.inputTokens + (pass1Output as any).telemetry?.outputTokens || 0;
    } else {
      pass1Output = await this.fallbackDiscovery(textContent, classification, context);
    }

    let pass2Outputs: Pass2ExtractionOutput[] = [];
    if (this.options.enablePass2Extraction && pass1Output.activities.length > 0) {
      const p2Start = Date.now();
      pass2Outputs = await this.extractAllCandidates(pass1Output, textContent, classification, context);
      pass2Latency = Date.now() - p2Start;
    }

    let validation: CompletenessValidationResult;
    let evidenceValidation: EvidenceValidationResult;
    let contradictions: Contradiction[] = [];

    if (this.options.enableValidation) {
      validation = validateCompleteness(pass1Output, pass2Outputs);
      evidenceValidation = validateEvidenceGrounding(textContent, pass2Outputs);
      contradictions = detectContradictions(pass2Outputs);
    } else {
      validation = { isComplete: true, missingCandidates: [], orphanedExtractions: [], duplicates: [], contradictions: [], fieldCoverage: {}, criticalFieldsMissing: [], recommendation: 'ACCEPT' };
      evidenceValidation = { isValid: true, fieldValidations: [], unsupportedFields: [] };
    }

    if (this.options.enableRetry && this.options.retryOnIncomplete && validation.recommendation === 'RETRY' && retryCount < this.options.maxRetries) {
      retryCount++;
      for (const missing of validation.missingCandidates) {
        try {
          const retryResult = await extractActivityPass2({
            candidate: missing,
            fullDocumentText: textContent,
            classification,
            context
          });
          pass2Outputs.push(retryResult);
        } catch (error) {
          console.warn('Retry failed for ' + missing.candidateId + ':', error);
        }
      }
      validation = validateCompleteness(pass1Output, pass2Outputs);
      evidenceValidation = validateEvidenceGrounding(textContent, pass2Outputs);
      contradictions = detectContradictions(pass2Outputs);
    }

    const finalActivities = await this.convertToFinalActivities(pass2Outputs, context);

    return {
      pass1: pass1Output,
      pass2: pass2Outputs,
      validation,
      evidenceValidation,
      contradictions,
      finalActivities,
      metadata: {
        totalLatencyMs: Date.now() - startTime,
        pass1LatencyMs: pass1Latency,
        pass2LatencyMs: pass2Latency,
        totalTokens,
        pass1Tokens: 0,
        pass2Tokens: 0,
        retryCount,
        timestamp: new Date().toISOString()
      }
    };
  }

  private async fallbackDiscovery(
    textContent: string,
    classification: DocumentClassification,
    context: AIExtractionContext
  ): Promise<Pass1Output> {
    const { extractCarbonActivities } = await import('./carbonSemanticExtractor');
    const semanticResult = await extractCarbonActivities(textContent, [], classification, context);

    const activities: ActivityCandidate[] = semanticResult.activities.map((a, i) => ({
      candidateId: 'fallback-' + i,
      activityHint: a.classification.activityType.toLowerCase(),
      confidence: a.confidence.overall,
      evidence: {
        text: a.documentProvenance.rawTextSnippet || textContent.substring(0, 500),
        page: 1
      },
      candidateFields: {
        quantity: a.reconstructedActivity.fields.quantity ? { value: String(a.reconstructedActivity.fields.quantity.value), unit: String(a.reconstructedActivity.fields.unit?.value || ''), rawText: '' } : undefined,
        date: a.reconstructedActivity.fields.activityDate ? { value: String(a.reconstructedActivity.fields.activityDate.value), rawText: '' } : undefined,
        supplier: a.reconstructedActivity.fields.supplier ? { value: String(a.reconstructedActivity.fields.supplier.value), rawText: '' } : undefined,
        facility: a.reconstructedActivity.fields.city ? { value: String(a.reconstructedActivity.fields.city.value), rawText: '' } : undefined,
        scope: a.classification.scope
      },
      pageNumbers: [1],
      requiresExtraction: true
    }));

    return {
      activities,
      documentStructure: { totalPages: 1, hasTables: false, sections: [] },
      warnings: ['Used fallback discovery (semantic extractor)']
    };
  }

  private async extractAllCandidates(
    pass1Output: Pass1Output,
    fullDocumentText: string,
    classification: DocumentClassification,
    context: AIExtractionContext
  ): Promise<Pass2ExtractionOutput[]> {
    const results: Pass2ExtractionOutput[] = [];

    for (const candidate of pass1Output.activities) {
      // Defensive: skip undefined/null candidates
      if (!candidate) {
        console.warn('Skipping undefined/null candidate in Pass 1 output');
        continue;
      }
      if (!candidate.requiresExtraction) continue;
      if (!candidate?.candidateId) {
        console.warn('Skipping candidate without candidateId:', candidate);
        continue;
      }

      try {
        const result = await extractActivityPass2({
          candidate,
          fullDocumentText,
          classification,
          context
        });
        results.push(result);
      } catch (error) {
        const candidateId = candidate?.candidateId ?? 'unknown';
        console.error('Pass 2 extraction failed for ' + candidateId + ':', error);
        results.push({
          candidateId: candidate?.candidateId ?? 'unknown',
          activityType: 'EXTRACTION_FAILED',
          quantity: { value: 0, unit: '', confidence: 0, evidence: '' },
          unit: { value: '', confidence: 0, evidence: '' },
          activityDate: null,
          supplier: null,
          facility: null,
          geography: null,
          region: null,
          city: null,
          scope: null,
          category: null,
          extractionConfidence: 0,
          warnings: ['Extraction failed: ' + (error instanceof Error ? error.message : 'Unknown error')],
          evidenceSpans: []
        });
      }
    }

    return results;
  }

  private async convertToFinalActivities(
    pass2Outputs: Pass2ExtractionOutput[],
    context: AIExtractionContext
  ): Promise<AIExtractedActivity[]> {
    const { reconstructActivities } = await import('./activityReconstructionEngine');

    return pass2Outputs
      .filter(o => o.activityType !== 'EXTRACTION_FAILED' && o.extractionConfidence > 0.3)
      .map((output, idx) => ({
        activityId: 'twopass-' + output.candidateId + '-' + Date.now(),
        reconstructedActivity: {
          fields: {
            activityType: { value: output.activityType, confidence: output.extractionConfidence, source: { rawText: output.evidenceSpans.find(s => s.field === 'activityType')?.text || '', extractionMethod: 'AI' }, extractionMethod: 'AI', normalized: false },
            quantity: { value: output.quantity.value, confidence: output.quantity.confidence, source: { rawText: output.quantity.evidence, extractionMethod: 'AI' }, extractionMethod: 'AI', normalized: false },
            unit: { value: output.unit.value, confidence: output.unit.confidence, source: { rawText: output.unit.evidence, extractionMethod: 'AI' }, extractionMethod: 'AI', normalized: false },
            activityDate: output.activityDate ? { value: output.activityDate.value, confidence: output.activityDate.confidence, source: { rawText: output.activityDate.evidence, extractionMethod: 'AI' }, extractionMethod: 'AI', normalized: false } : undefined,
            supplier: output.supplier ? { value: output.supplier.value, confidence: output.supplier.confidence, source: { rawText: output.supplier.evidence, extractionMethod: 'AI' }, extractionMethod: 'AI', normalized: false } : undefined,
            facility: output.facility ? { value: output.facility.value, confidence: output.facility.confidence, source: { rawText: output.facility.evidence, extractionMethod: 'AI' }, extractionMethod: 'AI', normalized: false } : undefined,
            geography: output.geography ? { value: output.geography.value, confidence: output.geography.confidence, source: { rawText: output.geography.evidence, extractionMethod: 'AI' }, extractionMethod: 'AI', normalized: false } : undefined,
            region: output.region ? { value: output.region.value, confidence: output.region.confidence, source: { rawText: output.region.evidence, extractionMethod: 'AI' }, extractionMethod: 'AI', normalized: false } : undefined,
            city: output.city ? { value: output.city.value, confidence: output.city.confidence, source: { rawText: output.city.evidence, extractionMethod: 'AI' }, extractionMethod: 'AI', normalized: false } : undefined,
            scope: output.scope ? { value: output.scope.value, confidence: output.scope.confidence, source: { rawText: output.scope.evidence, extractionMethod: 'AI' }, extractionMethod: 'AI', normalized: false } : undefined,
            category: output.category ? { value: output.category.value, confidence: output.category.confidence, source: { rawText: output.category.evidence, extractionMethod: 'AI' }, extractionMethod: 'AI', normalized: false } : undefined,
          },
          completenessScore: output.extractionConfidence,
          missingRequiredFields: [],
          derivations: [],
          readyForCalculation: true,
        },
        documentProvenance: {
          documentId: context.organizationId,
          rawTextSnippet: output.evidenceSpans.map(s => s.text).join(' | '),
        },
        confidence: {
          documentClassification: 0.9,
          textExtraction: 0.9,
          quantityExtraction: output.quantity.confidence,
          unitDetection: output.unit.confidence,
          activityClassification: output.extractionConfidence,
          temporalResolution: output.activityDate?.confidence || 0.5,
          geographyResolution: output.geography?.confidence || 0.5,
          hierarchyResolution: 0.5,
          overall: output.extractionConfidence,
          confidenceBand: this.getConfidenceBand(output.extractionConfidence),
          criticalFieldWeights: {},
        },
        classification: {
          activityType: output.activityType,
          scope: output.scope?.value || 1,
          category: output.category?.value || '',
          confidence: output.extractionConfidence,
          alternatives: [],
        },
        anomalies: output.warnings.map(w => ({ code: 'EXTRACTION_WARNING', message: w, severity: 'WARNING' })),
      }));
  }

  private getConfidenceBand(confidence: number): 'AUTO_APPROVE' | 'HIGH_CONFIDENCE' | 'REVIEW_RECOMMENDED' | 'MANUAL_REVIEW_REQUIRED' | 'REJECT' {
    if (confidence >= 0.95) return 'AUTO_APPROVE';
    if (confidence >= 0.85) return 'HIGH_CONFIDENCE';
    if (confidence >= 0.7) return 'REVIEW_RECOMMENDED';
    if (confidence >= 0.5) return 'MANUAL_REVIEW_REQUIRED';
    return 'REJECT';
  }
}

export function createTwoPassExtractor(options?: Partial<{
  enablePass1Discovery: boolean;
  enablePass2Extraction: boolean;
  enableValidation: boolean;
  enableRetry: boolean;
  maxRetries: number;
  retryOnIncomplete: boolean;
}>): TwoPassExtractor {
  return new TwoPassExtractor(options);
}

// Re-export types for convenience
export type { Pass1Output, Pass2ExtractionOutput, ActivityCandidate } from './pass1Extractor';
export type { Pass2ExtractionInput } from './pass2Extractor';
export type { CompletenessValidationResult, Contradiction, EvidenceValidationResult } from './validators';