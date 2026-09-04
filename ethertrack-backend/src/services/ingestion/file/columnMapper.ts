import { TargetField, TARGET_FIELD_ALIASES, ColumnMapping } from './types';

const EXACT_WEIGHT = 1.0;
const ALIAS_WEIGHT = 0.9;
const FUZZY_WEIGHT = 0.7;
const SEMANTIC_WEIGHT = 0.5;

function levenshtein(a: string, b: string): number {
  const matrix: number[][] = [];
  for (let i = 0; i <= b.length; i++) matrix[i] = [i];
  for (let j = 0; j <= a.length; j++) matrix[0][j] = j;

  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j] + 1
        );
      }
    }
  }
  return matrix[b.length][a.length];
}

function normalizeForMatch(str: string): string {
  return str
    .toLowerCase()
    .replace(/[_\-\s\/\(\)\[\]\.]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function calculateSimilarity(a: string, b: string): number {
  const normA = normalizeForMatch(a);
  const normB = normalizeForMatch(b);
  
  if (normA === normB) return 1.0;
  if (normA.includes(normB) || normB.includes(normA)) return 0.85;
  
  const dist = levenshtein(normA, normB);
  const maxLen = Math.max(normA.length, normB.length);
  if (maxLen === 0) return 0;
  return 1 - dist / maxLen;
}

export function mapColumns(
  headers: string[],
  sampleRows: Record<string, unknown>[],
  context?: { activityTypes?: string[]; knownUnits?: string[] }
): ColumnMapping[] {
  const mappings: ColumnMapping[] = [];

  for (const header of headers) {
    const sampleValues = sampleRows
      .slice(0, 5)
      .map(row => row[header])
      .filter(v => v !== null && v !== undefined && v !== '')
      .map(v => String(v));

    let bestMapping: ColumnMapping | null = null;
    let bestScore = 0;

    // Check each target field
    for (const [targetField, aliases] of Object.entries(TARGET_FIELD_ALIASES)) {
      const field = targetField as TargetField;
      
      // Skip 'ignored' field
      if (field === 'ignored') continue;

      // 1. Exact match
      for (const alias of aliases) {
        if (normalizeForMatch(header) === normalizeForMatch(alias)) {
          const score = EXACT_WEIGHT;
          if (score > bestScore) {
            bestScore = score;
            bestMapping = {
              sourceColumn: header,
              targetField: field,
              confidence: score,
              method: 'exact',
              sampleValues,
              warnings: []
            };
          }
        }
      }

      // 2. Alias match (substring)
      for (const alias of aliases) {
        const normHeader = normalizeForMatch(header);
        const normAlias = normalizeForMatch(alias);
        if (normHeader.includes(normAlias) || normAlias.includes(normHeader)) {
          const score = ALIAS_WEIGHT * (0.9 + 0.1 * (normAlias.length / Math.max(normHeader.length, normAlias.length)));
          if (score > bestScore) {
            bestScore = score;
            bestMapping = {
              sourceColumn: header,
              targetField: field,
              confidence: score,
              method: 'alias',
              sampleValues,
              warnings: []
            };
          }
        }
      }

      // 3. Fuzzy match
      for (const alias of aliases) {
        const similarity = calculateSimilarity(header, alias);
        if (similarity > 0.7) {
          const score = FUZZY_WEIGHT * similarity;
          if (score > bestScore) {
            bestScore = score;
            bestMapping = {
              sourceColumn: header,
              targetField: field,
              confidence: score,
              method: 'fuzzy',
              sampleValues,
              warnings: [`Fuzzy match to "${alias}" (similarity: ${(similarity * 100).toFixed(0)}%)`]
            };
          }
        }
      }
    }

    // 4. Semantic/Contextual matching for ambiguous columns
    if (!bestMapping || bestMapping.confidence < 0.6) {
      const semanticMatch = semanticColumnMatch(header, sampleValues, context);
      if (semanticMatch && semanticMatch.confidence > (bestMapping?.confidence || 0)) {
        bestMapping = semanticMatch;
        bestScore = semanticMatch.confidence;
      }
    }

    if (bestMapping) {
      // Check for ambiguity - multiple fields with similar scores
      const competingFields = checkAmbiguity(header, sampleValues, bestMapping.targetField);
      if (competingFields.length > 0) {
        bestMapping.warnings.push(
          `Ambiguous: could also be ${competingFields.map(f => f.field).join(', ')}`
        );
        bestMapping.confidence *= 0.8; // Reduce confidence for ambiguity
      }
      mappings.push(bestMapping);
    } else {
      // No mapping found
      mappings.push({
        sourceColumn: header,
        targetField: 'ignored',
        confidence: 0,
        method: 'none',
        sampleValues,
        warnings: ['No matching target field found - column will be ignored']
      });
    }
  }

  return mappings;
}

function semanticColumnMatch(
  header: string,
  sampleValues: string[],
  context?: { activityTypes?: string[]; knownUnits?: string[] }
): ColumnMapping | null {
  const normHeader = normalizeForMatch(header);
  const sampleStr = sampleValues.join(' ').toLowerCase();

  // Check for activity type based on sample values
  if (context?.activityTypes) {
    for (const activity of context.activityTypes) {
      const normActivity = normalizeForMatch(activity);
      if (sampleStr.includes(normActivity) || normActivity.includes(normHeader)) {
        return {
          sourceColumn: header,
          targetField: 'activityType',
          confidence: SEMANTIC_WEIGHT * 0.8,
          method: 'semantic',
          sampleValues,
          warnings: [`Semantic match: sample values contain "${activity}"`]
        };
      }
    }
  }

  // Check for unit column
  if (context?.knownUnits) {
    for (const unit of context.knownUnits) {
      const normUnit = normalizeForMatch(unit);
      if (sampleValues.some(v => normalizeForMatch(v).includes(normUnit))) {
        return {
          sourceColumn: header,
          targetField: 'unit',
          confidence: SEMANTIC_WEIGHT * 0.9,
          method: 'semantic',
          sampleValues,
          warnings: [`Semantic match: sample values contain unit "${unit}"`]
        };
      }
    }
  }

  // Check for date patterns in samples
  if (sampleValues.some(v => /\d{4}[-\/]\d{2}[-\/]\d{2}/.test(v) || /\d{2}[-\/]\d{2}[-\/]\d{4}/.test(v))) {
    if (normHeader.includes('date') || normHeader.includes('time') || normHeader.includes('period')) {
      return {
        sourceColumn: header,
        targetField: 'activityDate',
        confidence: SEMANTIC_WEIGHT * 0.85,
        method: 'semantic',
        sampleValues,
        warnings: ['Semantic match: date-like values detected']
      };
    }
  }

  // Check for numeric values (likely quantity)
  if (sampleValues.every(v => !isNaN(parseFloat(v.replace(/,/g, ''))) && isFinite(parseFloat(v.replace(/,/g, ''))))) {
    if (normHeader.includes('qty') || normHeader.includes('amount') || normHeader.includes('value') || 
        normHeader.includes('quantity') || normHeader.includes('consumption') || normHeader.includes('usage')) {
      return {
        sourceColumn: header,
        targetField: 'quantity',
        confidence: SEMANTIC_WEIGHT * 0.85,
        method: 'semantic',
        sampleValues,
        warnings: ['Semantic match: numeric values in quantity-like column']
      };
    }
  }

  return null;
}

function checkAmbiguity(
  header: string,
  sampleValues: string[],
  bestField: TargetField
): { field: TargetField; confidence: number }[] {
  const competitors: { field: TargetField; confidence: number }[] = [];
  const normHeader = normalizeForMatch(header);

  for (const [targetField, aliases] of Object.entries(TARGET_FIELD_ALIASES)) {
    const field = targetField as TargetField;
    if (field === 'ignored' || field === bestField) continue;

    for (const alias of aliases) {
      const similarity = calculateSimilarity(header, alias);
      if (similarity > 0.65) {
        competitors.push({ field, confidence: similarity });
        break;
      }
    }
  }

  return competitors.sort((a, b) => b.confidence - a.confidence);
}

export function applyMapping(
  row: Record<string, unknown>,
  mappings: ColumnMapping[]
): Record<TargetField, unknown> {
  const result: Record<string, unknown> = {};
  
  for (const mapping of mappings) {
    if (mapping.targetField === 'ignored') continue;
    const value = row[mapping.sourceColumn];
    if (value !== undefined && value !== null && value !== '') {
      result[mapping.targetField] = value;
    }
  }
  
  return result as Record<TargetField, unknown>;
}