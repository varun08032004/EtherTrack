/**
 * Pass 2: Per-Activity Extraction
 */

import { aiModelGateway } from '../../ai/modelGateway.mts';
import { scanInput } from '../../ai/modelSecurity';
import { extractAndParseJSON, extractAndCanonicalizeUnit, validateQuantityUnitPair, validateQuantityRange } from './quantityNormalizer';
import { buildPass2SystemPrompt } from './pass2Prompt';
import { pass2Examples } from './pass2Examples';
import { DocumentClassification, AIExtractionContext } from './types';
import { ActivityCandidate } from './pass1Extractor';

export interface Pass2ExtractionInput {
  candidate: ActivityCandidate;
  fullDocumentText: string;
  classification: DocumentClassification;
  context: AIExtractionContext;
}

export interface Pass2ExtractionOutput {
  candidateId: string;
  activityType: string;
  quantity: { value: number; unit: string; confidence: number; evidence: string };
  unit: { value: string; confidence: number; evidence: string };
  activityDate: { value: string; confidence: number; evidence: string } | null;
  supplier: { value: string; confidence: number; evidence: string } | null;
  facility: { value: string; confidence: number; evidence: string } | null;
  geography: { value: string; confidence: number; evidence: string } | null;
  region: { value: string; confidence: number; evidence: string } | null;
  city: { value: string; confidence: number; evidence: string } | null;
  scope: { value: 1 | 2 | 3; confidence: number; evidence: string } | null;
  category: { value: string; confidence: number; evidence: string } | null;
  extractionConfidence: number;
  warnings: string[];
  evidenceSpans: Array<{ field: string; text: string; location: string }>;
}

export async function extractActivityPass2(
  input: Pass2ExtractionInput
): Promise<Pass2ExtractionOutput> {
  const { candidate, fullDocumentText, classification, context } = input;

  const systemPrompt = buildPass2SystemPrompt(candidate);

  const securityScan = scanInput({
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: fullDocumentText }
    ],
    model: 'security-scan',
    temperature: 0,
    maxTokens: 100,
    metadata: {}
  });

  if (!securityScan.safe) {
    throw new Error('Security scan failed: ' + securityScan.threats.map(t => t.type).join(', '));
  }

  const example = pass2Examples[candidate.activityHint] || pass2Examples.default;

  const userMessage = `Extract detailed fields for activity ${candidate.candidateId} (${candidate.activityHint}) from this document. Return ONLY valid JSON matching the schema exactly.

Document:
${fullDocumentText}

JSON format (example for FORMAT only - extract from YOUR document):
${example}

IMPORTANT: The activity type is ${candidate.activityHint}. Extract from YOUR document using the correct values from YOUR document text.`;

  const result = await aiModelGateway.generate(
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessage }
    ],
    {
      temperature: 0.1,
      maxTokens: 4096,
      responseFormat: { type: 'json_object' },
      routingDecision: 'llm',
      organizationId: context.organizationId,
      userId: context.userId,
    }
  );

  let parsed: unknown = result.parsed;
  if (!parsed && result.content) {
    parsed = extractAndParseJSON(result.content);
  }

  if (!parsed) {
    throw new Error('Pass 2 (' + candidate.candidateId + '): Failed to parse JSON response. Raw: ' + result.content?.substring(0, 500));
  }

  const output = parsed as Pass2ExtractionOutput;

  const requiredFields = ['quantity', 'unit', 'activityDate', 'activityType'];
  for (const field of requiredFields) {
    const fieldValue = (output as any)[field];
    if (fieldValue && fieldValue.value !== null && fieldValue.value !== undefined) {
      if (!fieldValue.evidence || fieldValue.evidence === 'NO_EVIDENCE' || fieldValue.confidence === 0) {
        output.warnings.push('HALLUCINATION_DETECTED: ' + field + ' has value but no evidence');
        if (!output.evidenceSpans) output.evidenceSpans = [];
        output.evidenceSpans.push({
          field: field,
          text: 'HALLUCINATION_DETECTED',
          location: 'unknown'
        });
        output[field as keyof Pass2ExtractionOutput] = null as any;
      }
    }
  }

  if (!output.evidenceSpans) output.evidenceSpans = [];
  for (const span of output.evidenceSpans) {
    if (span.text !== 'HALLUCINATION_DETECTED') {
      const normalizedSource = fullDocumentText.toLowerCase();
      const normalizedEvidence = span.text.toLowerCase().replace(/[,\s]+/g, ' ').trim();
      if (!normalizedSource.includes(normalizedEvidence.substring(0, Math.min(100, normalizedEvidence.length)))) {
        output.warnings.push('EVIDENCE_MISMATCH: Evidence for ' + span.field + ' not found in source');
      }
    }
  }

  const activityType = output.activityType;
  if (output.quantity && output.quantity.value !== null && output.quantity.value !== undefined) {
    const qtyValue = typeof output.quantity.value === 'string'
      ? parseFloat(output.quantity.value.toString().replace(/[,\s]/g, ''))
      : Number(output.quantity.value);

    if (!isNaN(qtyValue)) {
      const unitText = output.unit?.value || output.quantity?.unit || '';
      const unitInfo = extractAndCanonicalizeUnit(unitText);
      if (unitInfo) {
        let normalizedValue = qtyValue;
        let canonicalUnit = unitInfo.canonical;

        if (unitInfo.dimension === 'energy') {
          if (canonicalUnit === 'mwh') { normalizedValue = qtyValue * 1000; canonicalUnit = 'kwh'; }
          else if (canonicalUnit === 'gwh') { normalizedValue = qtyValue * 1000000; canonicalUnit = 'kwh'; }
          else if (canonicalUnit === 'wh') { normalizedValue = qtyValue / 1000; canonicalUnit = 'kwh'; }
        } else if (unitInfo.dimension === 'volume') {
          if (canonicalUnit === 'kl') { normalizedValue = qtyValue * 1000; canonicalUnit = 'l'; }
          else if (canonicalUnit === 'ml') { normalizedValue = qtyValue / 1000; canonicalUnit = 'l'; }
        } else if (unitInfo.dimension === 'mass') {
          if (canonicalUnit === 'kg' && normalizedValue >= 1000) {
            normalizedValue = normalizedValue / 1000;
            canonicalUnit = 'tonne';
          }
        }

        output.quantity.value = normalizedValue;
        output.quantity.unit = canonicalUnit;
        output.unit.value = canonicalUnit;
        output.unit.confidence = Math.max(output.unit.confidence, unitInfo.confidence);

        const unitValidation = validateQuantityUnitPair(activityType, canonicalUnit, normalizedValue);
        if (!unitValidation.valid) {
          output.warnings.push(...unitValidation.warnings);
        }

        const rangeValidation = validateQuantityRange(activityType, normalizedValue, canonicalUnit);
        if (!rangeValidation.valid) {
          output.warnings.push(...rangeValidation.warnings);
        }
      }
    }

    if (output.unit?.value && !output.quantity?.unit) {
      const unitInfo = extractAndCanonicalizeUnit(output.unit.value);
      if (unitInfo) {
        output.unit.value = unitInfo.canonical;
        output.unit.confidence = Math.max(output.unit.confidence, unitInfo.confidence);
      }
    }

  }
  // Ensure candidateId matches
  if (!output.candidateId) {
    output.candidateId = candidate.candidateId;
  } else if (output.candidateId !== candidate.candidateId) {
    throw new Error('Pass 2 (' + candidate.candidateId + '): candidateId mismatch');
  }

  return output;
}
