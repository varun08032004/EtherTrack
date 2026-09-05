import {
  OrganizationSemanticMapping,
  AIExtractedActivity,
  AIExtractionContext,
} from './types';

interface SemanticMemoryStore {
  mappings: Map<string, OrganizationSemanticMapping>;
  patterns: Map<string, PatternFrequency>;
  corrections: Map<string, CorrectionRecord>;
}

interface PatternFrequency {
  pattern: string;
  canonicalMeaning: string;
  count: number;
  lastSeen: string;
  confidence: number;
}

interface CorrectionRecord {
  originalValue: string;
  correctedValue: string;
  field: string;
  organizationId: string;
  correctedBy: string;
  correctedAt: string;
  confidence: number;
}

const semanticMemory: SemanticMemoryStore = {
  mappings: new Map(),
  patterns: new Map(),
  corrections: new Map(),
};

const MIN_CONFIRMATIONS_FOR_AUTO = 3;
const MIN_CONFIDENCE_FOR_SUGGESTION = 0.7;
const DECAY_FACTOR = 0.95; // Decay old patterns

function generateMappingKey(orgId: string, pattern: string): string {
  return `${orgId}:${pattern}`;
}

function generatePatternKey(pattern: string, meaning: string): string {
  return `${pattern}→${meaning}`;
}

export function recordSemanticMapping(
  organizationId: string,
  sourcePattern: string,
  canonicalMeaning: string,
  approvedBy: string,
  confidence: number = 1.0
): OrganizationSemanticMapping {
  const key = generateMappingKey(organizationId, sourcePattern);
  const now = new Date().toISOString();

  let mapping = semanticMemory.mappings.get(key);

  if (mapping) {
    mapping.confidence = Math.min(1.0, mapping.confidence + 0.1);
    mapping.usageCount++;
    mapping.updatedAt = now;
    mapping.approvalStatus = 'USER_CONFIRMED';
  } else {
    mapping = {
      organizationId,
      sourcePattern,
      canonicalMeaning,
      confidence: Math.max(confidence, MIN_CONFIDENCE_FOR_SUGGESTION),
      approvalStatus: 'USER_CONFIRMED',
      usageCount: 1,
      createdAt: now,
      updatedAt: now,
    };
  }

  semanticMemory.mappings.set(key, mapping);

  // Also record as pattern frequency
  const patternKey = generatePatternKey(sourcePattern, canonicalMeaning);
  let pattern = semanticMemory.patterns.get(patternKey);
  if (pattern) {
    pattern.count++;
    pattern.lastSeen = new Date().toISOString();
    pattern.confidence = Math.min(1.0, pattern.confidence + 0.05);
  } else {
    pattern = {
      pattern: sourcePattern,
      canonicalMeaning,
      count: 1,
      lastSeen: new Date().toISOString(),
      confidence: 0.6,
    };
    semanticMemory.patterns.set(patternKey, pattern);
  }

  return mapping;
}

export function recordCorrection(
  organizationId: string,
  field: string,
  originalValue: string,
  correctedValue: string,
  correctedBy: string,
  confidence: number = 0.9
): void {
  const key = `${organizationId}:${field}:${originalValue}→${correctedValue}`;

  const record: CorrectionRecord = {
    originalValue,
    correctedValue,
    field,
    organizationId,
    correctedBy,
    correctedAt: new Date().toISOString(),
    confidence,
  };

  semanticMemory.corrections.set(key, record);

  // Also create a semantic mapping from this correction
  recordSemanticMapping(organizationId, originalValue, correctedValue, correctedBy, confidence);
}

export function getSemanticMapping(
  organizationId: string,
  sourcePattern: string
): OrganizationSemanticMapping | undefined {
  return semanticMemory.mappings.get(generateMappingKey(organizationId, sourcePattern));
}

export function getSemanticMappingsForOrg(organizationId: string): OrganizationSemanticMapping[] {
  const results: OrganizationSemanticMapping[] = [];
  for (const [key, mapping] of semanticMemory.mappings.entries()) {
    if (mapping.organizationId === organizationId) {
      results.push(mapping);
    }
  }
  return results;
}

export function applySemanticMappings(
  activity: import('./types').AIExtractedActivity,
  context: import('./types').AIExtractionContext
): import('./types').AIExtractedActivity {
  if (!context.organizationSemanticMappings || context.organizationSemanticMappings.length === 0) {
    return activity;
  }

  const modifiedActivity = { ...activity };
  const fields = modifiedActivity.reconstructedActivity.fields;

  // Apply mappings to each field
  for (const [fieldName, field] of Object.entries(fields)) {
    if (!field || !field.value) continue;

    const valueStr = String(field.value);
    const mappingKey = generateMappingKey(context.organizationId, valueStr);
    const mapping = semanticMemory.mappings.get(mappingKey);

    if (mapping && mapping.approvalStatus === 'USER_CONFIRMED' && mapping.confidence >= MIN_CONFIDENCE_FOR_SUGGESTION) {
      // Apply the mapping
      field.value = mapping.canonicalMeaning;
      field.confidence = Math.max(field.confidence, mapping.confidence);
      field.normalized = true;
      field.normalizationDetails = `Applied org semantic mapping: "${valueStr}" → "${mapping.canonicalMeaning}"`;
      field.extractionMethod = 'USER_CONFIRMED' as any;
    }
  }

  return modifiedActivity;
}

export function getPatternSuggestions(
  organizationId: string,
  inputPattern: string,
  limit: number = 5
): { pattern: string; canonicalMeaning: string; confidence: number; count: number }[] {
  const suggestions: { pattern: string; canonicalMeaning: string; confidence: number; count: number }[] = [];

  const normalizedInput = inputPattern.toLowerCase().trim();

  for (const [key, pattern] of semanticMemory.patterns.entries()) {
    const [storedPattern] = key.split('→');
    if (storedPattern.toLowerCase().includes(normalizedInput) ||
      normalizedInput.includes(storedPattern.toLowerCase())) {
      suggestions.push({
        pattern: storedPattern,
        canonicalMeaning: pattern.canonicalMeaning,
        confidence: pattern.confidence,
        count: pattern.count,
      });
    }
  }

  // Also check mappings
  for (const [key, mapping] of semanticMemory.mappings.entries()) {
    if (mapping.organizationId !== organizationId) continue;

    if (mapping.sourcePattern.toLowerCase().includes(normalizedInput) ||
      normalizedInput.includes(mapping.sourcePattern.toLowerCase())) {
      suggestions.push({
        pattern: mapping.sourcePattern,
        canonicalMeaning: mapping.canonicalMeaning,
        confidence: mapping.confidence,
        count: mapping.usageCount,
      });
    }
  }

  // Sort by confidence * count
  suggestions.sort((a, b) => (b.confidence * b.count) - (a.confidence * a.count));

  return suggestions.slice(0, limit);
}

export function getTopPatterns(organizationId: string, limit: number = 20): {
  pattern: string;
  canonicalMeaning: string;
  confidence: number;
  count: number;
  approvalStatus: string;
}[] {
  const results: { pattern: string; canonicalMeaning: string; confidence: number; count: number; approvalStatus: string }[] = [];

  for (const [key, pattern] of semanticMemory.patterns.entries()) {
    const [patternStr] = key.split('→');
    const mappingKey = generateMappingKey(organizationId, patternStr);
    const mapping = semanticMemory.mappings.get(mappingKey);

    if (mapping && mapping.organizationId === organizationId) {
      results.push({
        pattern: patternStr,
        canonicalMeaning: pattern.canonicalMeaning,
        confidence: pattern.confidence,
        count: pattern.count,
        approvalStatus: mapping.approvalStatus,
      });
    }
  }

  results.sort((a, b) => (b.confidence * b.count) - (a.confidence * a.count));
  return results.slice(0, limit);
}

export function getCorrectionHistory(
  organizationId: string,
  field?: string,
  limit: number = 50
): {
  originalValue: string;
  correctedValue: string;
  field: string;
  correctedBy: string;
  correctedAt: string;
  confidence: number;
}[] {
  const results: typeof results = [];

  for (const [key, correction] of semanticMemory.corrections.entries()) {
    if (correction.organizationId !== organizationId) continue;
    if (field && correction.field !== field) continue;

    results.push({
      originalValue: correction.originalValue,
      correctedValue: correction.correctedValue,
      field: correction.field,
      correctedBy: correction.correctedBy,
      correctedAt: correction.correctedAt,
      confidence: correction.confidence,
    });
  }

  results.sort((a, b) => new Date(b.correctedAt).getTime() - new Date(a.correctedAt).getTime());
  return results.slice(0, limit);
}

export function decayOldPatterns(): number {
  let decayed = 0;
  const now = Date.now();
  const maxAge = 365 * 24 * 60 * 60 * 1000; // 1 year

  for (const [key, pattern] of semanticMemory.patterns.entries()) {
    const age = now - new Date(pattern.lastSeen).getTime();
    if (age > maxAge) {
      pattern.confidence *= DECAY_FACTOR;
      if (pattern.confidence < 0.3) {
        semanticMemory.patterns.delete(key);
        decayed++;
      }
    }
  }

  return decayed;
}

export function getMemoryStats(organizationId: string): {
  totalMappings: number;
  confirmedMappings: number;
  suggestedMappings: number;
  totalPatterns: number;
  totalCorrections: number;
  topPatterns: { pattern: string; count: number; confidence: number }[];
} {
  let confirmedMappings = 0;
  let suggestedMappings = 0;
  let totalMappings = 0;

  for (const [key, mapping] of semanticMemory.mappings.entries()) {
    if (mapping.organizationId !== organizationId) continue;
    totalMappings++;
    if (mapping.approvalStatus === 'USER_CONFIRMED') confirmedMappings++;
    else if (mapping.approvalStatus === 'SUGGESTED') suggestedMappings++;
  }

  let totalPatterns = 0;
  for (const [key, pattern] of semanticMemory.patterns.entries()) {
    const [patternStr] = key.split('→');
    const mappingKey = generateMappingKey(organizationId, patternStr);
    const mapping = semanticMemory.mappings.get(mappingKey);
    if (mapping && mapping.organizationId === organizationId) {
      totalPatterns++;
    }
  }

  let totalCorrections = 0;
  for (const [key, correction] of semanticMemory.corrections.entries()) {
    if (correction.organizationId === organizationId) totalCorrections++;
  }

  const topPatterns = getTopPatterns(organizationId, 10).map(p => ({
    pattern: p.pattern,
    count: p.count,
    confidence: p.confidence,
  }));

  return {
    totalMappings,
    confirmedMappings,
    suggestedMappings,
    totalPatterns,
    totalCorrections,
    topPatterns,
  };
}

export function promoteMapping(
  organizationId: string,
  sourcePattern: string,
  promotedBy: string
): boolean {
  const key = generateMappingKey(organizationId, sourcePattern);
  const mapping = semanticMemory.mappings.get(key);

  if (!mapping) return false;

  if (mapping.approvalStatus === 'SUGGESTED') {
    mapping.approvalStatus = 'USER_CONFIRMED';
    mapping.confidence = Math.max(mapping.confidence, 0.7);
    mapping.updatedAt = new Date().toISOString();
    return true;
  }

  return false;
}

export function demoteMapping(
  organizationId: string,
  sourcePattern: string,
  demotedBy: string,
  reason?: string
): boolean {
  const key = generateMappingKey(organizationId, sourcePattern);
  const mapping = semanticMemory.mappings.get(key);

  if (!mapping) return false;

  if (mapping.approvalStatus === 'USER_CONFIRMED') {
    mapping.approvalStatus = 'SUGGESTED';
    mapping.confidence = Math.max(mapping.confidence * 0.5, 0.3);
    mapping.updatedAt = new Date().toISOString();
    return true;
  }

  return false;
}

export function clearOrganizationMemory(organizationId: string): number {
  let cleared = 0;

  for (const [key, mapping] of semanticMemory.mappings.entries()) {
    if (mapping.organizationId === organizationId) {
      semanticMemory.mappings.delete(key);
      cleared++;
    }
  }

  for (const [key, pattern] of semanticMemory.patterns.entries()) {
    const [patternStr] = key.split('→');
    const mappingKey = generateMappingKey(organizationId, patternStr);
    const mapping = semanticMemory.mappings.get(mappingKey);
    if (mapping && mapping.organizationId === organizationId) {
      semanticMemory.patterns.delete(key);
      cleared++;
    }
  }

  for (const [key, correction] of semanticMemory.corrections.entries()) {
    if (correction.organizationId === organizationId) {
      semanticMemory.corrections.delete(key);
      cleared++;
    }
  }

  return cleared;
}

export function exportOrganizationMemory(organizationId: string): string {
  const data = {
    mappings: getSemanticMappingsForOrg(organizationId),
    patterns: getTopPatterns(organizationId, 1000),
    corrections: getCorrectionHistory(organizationId, undefined, 1000),
    exportedAt: new Date().toISOString(),
  };
  return JSON.stringify(data, null, 2);
}

export function importOrganizationMemory(organizationId: string, jsonData: string): {
  mappingsImported: number;
  correctionsImported: number;
  errors: string[];
} {
  const errors: string[] = [];
  let mappingsImported = 0;
  let correctionsImported = 0;

  try {
    const data = JSON.parse(jsonData);

    if (data.mappings && Array.isArray(data.mappings)) {
      for (const mapping of data.mappings) {
        if (mapping.organizationId === organizationId) {
          const key = generateMappingKey(organizationId, mapping.sourcePattern);
          semanticMemory.mappings.set(key, mapping);
          mappingsImported++;
        }
      }
    }

    if (data.corrections && Array.isArray(data.corrections)) {
      for (const correction of data.corrections) {
        if (correction.organizationId === organizationId) {
          const key = `${organizationId}:${correction.field}:${correction.originalValue}→${correction.correctedValue}`;
          semanticMemory.corrections.set(key, correction);
          correctionsImported++;
        }
      }
    }
  } catch (e) {
    errors.push(e instanceof Error ? e.message : 'Unknown error');
  }

  return { mappingsImported, correctionsImported, errors };
}

export function clearAllMemory(): void {
  semanticMemory.mappings.clear();
  semanticMemory.patterns.clear();
  semanticMemory.corrections.clear();
}

export function getAllOrganizations(): string[] {
  const orgs = new Set<string>();
  for (const [_, mapping] of semanticMemory.mappings.entries()) {
    orgs.add(mapping.organizationId);
  }
  return Array.from(orgs);
}