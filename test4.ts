/**
 * Pass 2: Per-Activity Extraction
 */

import { aiModelGateway } from '../../ai/modelGateway';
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

  const userMessage = 'test';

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

  let parsed: unknown = null;
  if (result.content) {
    parsed = extractAndParseJSON('{' + result.content);
  }

  if (!parsed) {
    throw new Error('Pass 2 (' + candidate.candidateId + '): Failed to parse JSON response. Raw: ' + result.content?.substring(0, 500));
  }

  const output = parsed as Pass2ExtractionOutput;


