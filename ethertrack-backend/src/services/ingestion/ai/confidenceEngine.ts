import {
  AIExtractedActivity,
  AIExtractionContext,
  CarbonExtractionConfidence,
  AIExtractionWarning,
} from './types';
import { Decimal } from 'decimal.js';

const CRITICAL_FIELD_WEIGHTS: Record<string, number> = {
  quantityExtraction: 0.30,
  unitDetection: 0.25,
  activityClassification: 0.20,
  temporalResolution: 0.10,
  geographyResolution: 0.05,
  hierarchyResolution: 0.05,
  textExtraction: 0.03,
  documentClassification: 0.02,
};

const CONFIDENCE_BAND_THRESHOLDS: Record<ConfidenceBand, { min: number; max: number }> = {
  AUTO_APPROVE: { min: 0.95, max: 1.0 },
  HIGH_CONFIDENCE: { min: 0.85, max: 0.949 },
  REVIEW_RECOMMENDED: { min: 0.70, max: 0.849 },
  MANUAL_REVIEW_REQUIRED: { min: 0.40, max: 0.699 },
  REJECT: { min: 0.0, max: 0.399 },
};

export function calculateConfidence(
  activities: AIExtractedActivity[],
  context?: AIExtractionContext
): CarbonExtractionConfidence {
  if (activities.length === 0) {
    return createEmptyConfidence();
  }

  // Calculate per-field averages
  const fieldAverages: Record<string, number> = {};
  for (const field of Object.keys(CRITICAL_FIELD_WEIGHTS)) {
    let sum = 0;
    let count = 0;
    for (const activity of activities) {
      const conf = activity.confidence[field as keyof typeof activity.confidence];
      if (typeof conf === 'number') {
        sum += conf;
        count++;
      }
    }
    fieldAverages[field] = count > 0 ? sum / count : 0;
  }

  // Calculate weighted overall
  let weightedSum = 0;
  let totalWeight = 0;
  for (const [field, weight] of Object.entries(CRITICAL_FIELD_WEIGHTS)) {
    const avg = fieldAverages[field] || 0;
    weightedSum += avg * weight;
    totalWeight += weight;
  }

  const overall = totalWeight > 0 ? weightedSum / totalWeight : 0;
  const confidenceBand = getConfidenceBand(overall);

  // Apply penalties for critical issues
  const adjustedOverall = applyPenalties(overall, activities);

  return {
    documentClassification: fieldAverages.documentClassification || 0,
    textExtraction: fieldAverages.textExtraction || 0,
    quantityExtraction: fieldAverages.quantityExtraction || 0,
    unitDetection: fieldAverages.unitDetection || 0,
    activityClassification: fieldAverages.activityClassification || 0,
    temporalResolution: fieldAverages.temporalResolution || 0,
    geographyResolution: fieldAverages.geographyResolution || 0,
    hierarchyResolution: fieldAverages.hierarchyResolution || 0,
    overall: Math.round(adjustedOverall * 100) / 100,
    confidenceBand: getConfidenceBand(adjustedOverall),
    criticalFieldWeights: fieldAverages,
  };
}

function createEmptyConfidence(): CarbonExtractionConfidence {
  return {
    documentClassification: 0,
    textExtraction: 0,
    quantityExtraction: 0,
    unitDetection: 0,
    activityClassification: 0,
    temporalResolution: 0,
    geographyResolution: 0,
    hierarchyResolution: 0,
    overall: 0,
    confidenceBand: 'REJECT',
    criticalFieldWeights: {
      quantityExtraction: 0,
      unitDetection: 0,
      activityClassification: 0,
      temporalResolution: 0,
      geographyResolution: 0,
      hierarchyResolution: 0,
      textExtraction: 0,
      documentClassification: 0,
    },
  };
}

export function getConfidenceBand(score: number): ConfidenceBand {
  if (score >= 0.95) return 'AUTO_APPROVE';
  if (score >= 0.85) return 'HIGH_CONFIDENCE';
  if (score >= 0.70) return 'REVIEW_RECOMMENDED';
  if (score >= 0.40) return 'MANUAL_REVIEW_REQUIRED';
  return 'REJECT';
}

export function getConfidenceBandInfo(band: ConfidenceBand): {
  label: string;
  description: string;
  color: string;
  autoProcess: boolean;
} {
  const info: Record<ConfidenceBand, { label: string; description: string; color: string; autoProcess: boolean }> = {
    AUTO_APPROVE: {
      label: 'Auto Approve',
      description: 'High confidence - suitable for automatic processing without review',
      color: '#10B981',
      autoProcess: true,
    },
    HIGH_CONFIDENCE: {
      label: 'High Confidence',
      description: 'Strong confidence - minimal review recommended',
      color: '#3B82F6',
      autoProcess: true,
    },
    REVIEW_RECOMMENDED: {
      label: 'Review Recommended',
      description: 'Good confidence - human review recommended for verification',
      color: '#F59E0B',
      autoProcess: false,
    },
    MANUAL_REVIEW_REQUIRED: {
      label: 'Manual Review Required',
      description: 'Moderate confidence - human review required before processing',
      color: '#EF4444',
      autoProcess: false,
    },
    REJECT: {
      label: 'Reject',
      description: 'Low confidence - should not be processed automatically',
      color: '#7F1D1D',
      autoProcess: false,
    },
  };
  return info[band];
}

export function applyPenalties(overall: number, activities: AIExtractedActivity[]): number {
  let adjusted = overall;

  // Penalty for missing critical fields
  for (const activity of activities) {
    const missing = activity.reconstructedActivity.missingRequiredFields.length;
    if (missing > 0) {
      adjusted *= Math.max(0.5, 1 - missing * 0.15);
    }

    // Penalty for low field confidences
    for (const [_, field] of Object.entries(activity.reconstructedActivity.fields)) {
      if (field && field.confidence < 0.3) {
        adjusted *= 0.9;
      }
    }

    // Penalty for unresolved ambiguities
    if (activity.classification.alternatives.length > 0) {
      const topAlt = activity.classification.alternatives[0];
      if (activity.classification.confidence - topAlt.confidence < 0.1) {
        adjusted *= 0.85;
      }
    }
  }

  // Penalty for anomalies
  const totalWarnings = activities.reduce((sum, a) => sum + a.anomalies.length, 0);
  if (totalWarnings > 0) {
    adjusted *= Math.max(0.6, 1 - totalWarnings * 0.05);
  }

  return Math.max(0, Math.min(1, adjusted));
}

export function calculateFieldConfidence(
  value: unknown,
  extractionMethod: import('./types').ExtractionMethod,
  rawText?: string,
  context?: { expectedType?: string; expectedRange?: [number, number] }
): number {
  let baseConfidence = 0.5;

  // Base confidence by extraction method
  switch (extractionMethod) {
    case 'USER_CONFIRMED':
      baseConfidence = 1.0;
      break;
    case 'RULE':
      baseConfidence = 0.95;
      break;
    case 'TABLE':
      baseConfidence = 0.9;
      break;
    case 'TEXT':
      baseConfidence = 0.8;
      break;
    case 'OCR':
      baseConfidence = 0.7;
      break;
    case 'AI':
      baseConfidence = 0.75;
      break;
    case 'DERIVED':
      baseConfidence = 0.85;
      break;
  }

  // Adjust based on value quality
  if (value === null || value === undefined || value === '') {
    return 0;
  }

  if (typeof value === 'number') {
    if (isNaN(value) || !isFinite(value)) return 0;
    if (context?.expectedRange && (value < context.expectedRange[0] || value > context.expectedRange[1])) {
      baseConfidence *= 0.7;
    }
  }

  if (typeof value === 'string') {
    if (value.trim().length === 0) return 0;
    // Check if it looks like a valid value
    if (value.length < 2) baseConfidence *= 0.5;
  }

  // Raw text availability boost
  if (rawText && rawText.length > 0) {
    baseConfidence += 0.05;
  }

  return Math.max(0, Math.min(1, baseConfidence));
}

export function computeActivityConfidence(activity: AIExtractedActivity): number {
  const weights = CRITICAL_FIELD_WEIGHTS;
  let weightedSum = 0;
  let totalWeight = 0;

  for (const [field, weight] of Object.entries(weights)) {
    const conf = activity.confidence[field as keyof typeof activity.confidence];
    if (typeof conf === 'number') {
      weightedSum += conf * weight;
      totalWeight += weight;
    }
  }

  return totalWeight > 0 ? weightedSum / totalWeight : 0.5;
}

export function shouldAutoProcess(confidence: CarbonExtractionConfidence): boolean {
  return confidence.confidenceBand === 'AUTO_APPROVE' ||
    confidence.confidenceBand === 'HIGH_CONFIDENCE';
}

export function shouldRouteToReview(confidence: CarbonExtractionConfidence): boolean {
  return confidence.confidenceBand === 'REVIEW_RECOMMENDED' ||
    confidence.confidenceBand === 'MANUAL_REVIEW_REQUIRED';
}

export function shouldReject(confidence: CarbonExtractionConfidence): boolean {
  return confidence.confidenceBand === 'REJECT';
}

export function getRequiredReviewLevel(confidence: CarbonExtractionConfidence): 'NONE' | 'PEER' | 'EXPERT' | 'REJECT' {
  switch (confidence.confidenceBand) {
    case 'AUTO_APPROVE':
    case 'HIGH_CONFIDENCE':
      return 'NONE';
    case 'REVIEW_RECOMMENDED':
      return 'PEER';
    case 'MANUAL_REVIEW_REQUIRED':
      return 'EXPERT';
    case 'REJECT':
      return 'REJECT';
  }
}

export function generateConfidenceReport(
  activities: AIExtractedActivity[],
  context?: AIExtractionContext
): {
  overall: CarbonExtractionConfidence;
  perActivity: Array<{
    activityId: string;
    confidence: CarbonExtractionConfidence;
    reviewLevel: 'NONE' | 'PEER' | 'EXPERT' | 'REJECT';
  }>;
  summary: {
    totalActivities: number;
    autoApprove: number;
    needsReview: number;
    needsExpertReview: number;
    rejected: number;
  };
} {
  const overall = calculateConfidence(activities, context);
  const perActivity = activities.map(a => ({
    activityId: a.activityId,
    confidence: calculateConfidence([a]),
    reviewLevel: getRequiredReviewLevel(calculateConfidence([a])),
  }));

  const summary = {
    totalActivities: activities.length,
    autoApprove: perActivity.filter(p => p.reviewLevel === 'NONE').length,
    needsReview: perActivity.filter(p => p.reviewLevel === 'PEER').length,
    needsExpertReview: perActivity.filter(p => p.reviewLevel === 'EXPERT').length,
    rejected: perActivity.filter(p => p.reviewLevel === 'REJECT').length,
  };

  return { overall, perActivity, summary };
}