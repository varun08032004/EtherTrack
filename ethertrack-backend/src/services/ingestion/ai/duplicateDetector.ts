import {
  AIExtractedActivity,
  DuplicateDetectionResult,
  DuplicateClassification,
  AIExtractionContext,
} from './types';
import { createHash } from 'crypto';

interface DocumentFingerprint {
  documentId: string;
  fileHash: string;
  supplier?: string;
  invoiceNumber?: string;
  invoiceDate?: string;
  totalAmount?: number;
  totalQuantity?: number;
  activitySignatures: ActivitySignature[];
}

interface ActivitySignature {
  activityType: string;
  quantity: number;
  unit: string;
  activityDate: string;
  scope: 1 | 2 | 3;
  supplier?: string;
  hash: string;
}

interface DuplicateMatch {
  existingDocumentId: string;
  existingActivityId: string;
  matchScore: number;
  matchReasons: string[];
  classification: DuplicateClassification;
}

const SIMILARITY_THRESHOLDS = {
  EXACT: 1.0,
  LIKELY: 0.85,
  POSSIBLE: 0.70,
};

const RECURRING_INVOICE_TOLERANCE_DAYS = 35;

const documentFingerprints = new Map<string, DocumentFingerprint>();
const activitySignatures = new Map<string, ActivitySignature>();

function computeFileHash(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex');
}

function computeActivityHash(activity: import('./types').AIExtractedActivity): string {
  const signature = [
    activity.classification.activityType,
    activity.reconstructedActivity.fields.quantity?.value,
    activity.reconstructedActivity.fields.unit?.value,
    activity.reconstructedActivity.fields.activityDate?.value,
    activity.classification.scope,
    activity.reconstructedActivity.fields.supplier?.value,
  ].filter(v => v !== undefined).join('|');

  return createHash('sha256').update(signature).digest('hex').substring(0, 16);
}

function computeDocumentFingerprint(
  activity: import('./types').AIExtractedActivity,
  fileBuffer?: Buffer
): DocumentFingerprint {
  const supplier = String(activity.reconstructedActivity.fields.supplier?.value || '');
  const invoiceNumber = String(activity.reconstructedActivity.fields.invoiceNumber?.value || '');
  const invoiceDate = String(activity.reconstructedActivity.fields.invoiceDate?.value || '');
  const totalAmount = activity.reconstructedActivity.fields.totalAmount?.value as number;
  const totalQuantity = activity.reconstructedActivity.fields.quantity?.value as number;

  const activitySignature = {
    activityType: activity.classification.activityType,
    quantity: activity.reconstructedActivity.fields.quantity?.value as number,
    unit: String(activity.reconstructedActivity.fields.unit?.value || ''),
    activityDate: String(activity.reconstructedActivity.fields.activityDate?.value || ''),
    scope: activity.classification.scope,
    supplier,
    hash: computeActivityHash(activity),
  };

  return {
    documentId: activity.documentProvenance.documentId,
    fileHash: fileBuffer ? computeFileHash(fileBuffer) : '',
    supplier,
    invoiceNumber,
    invoiceDate,
    totalAmount,
    totalQuantity,
    activitySignatures: [activitySignature],
  };
}

function calculateMatchScore(
  fp1: DocumentFingerprint,
  fp2: DocumentFingerprint,
  act1: import('./types').ActivitySignature,
  act2: import('./types').ActivitySignature
): { score: number; reasons: string[] } {
  let score = 0;
  const reasons: string[] = [];

  if (fp1.fileHash && fp2.fileHash && fp1.fileHash === fp2.fileHash) {
    score += 0.4;
    reasons.push('Identical file hash');
  }

  if (fp1.invoiceNumber && fp2.invoiceNumber &&
    fp1.invoiceNumber === fp2.invoiceNumber &&
    fp1.invoiceNumber.length > 3) {
    score += 0.3;
    reasons.push(`Same invoice number: ${fp1.invoiceNumber}`);
  }

  if (fp1.supplier && fp2.supplier && fp1.supplier === fp2.supplier) {
    score += 0.15;
    reasons.push(`Same supplier: ${fp1.supplier}`);
  }

  if (fp1.invoiceDate && fp2.invoiceDate) {
    const date1 = new Date(fp1.invoiceDate);
    const date2 = new Date(fp2.invoiceDate);
    if (!isNaN(date1.getTime()) && !isNaN(date2.getTime())) {
      const diffDays = Math.abs(date1.getTime() - date2.getTime()) / (1000 * 60 * 60 * 24);
      if (diffDays === 0) {
        score += 0.1;
        reasons.push('Same invoice date');
      } else if (diffDays <= RECURRING_INVOICE_TOLERANCE_DAYS) {
        score += 0.05;
        reasons.push(`Similar invoice date (${diffDays} days apart)`);
      }
    }
  }

  if (act1.hash === act2.hash) {
    score += 0.25;
    reasons.push('Identical activity signature (type, quantity, unit, date, scope, supplier)');
  } else {
    let activityScore = 0;
    if (act1.activityType === act2.activityType) activityScore += 0.05;
    if (act1.quantity === act2.quantity) activityScore += 0.05;
    if (act1.unit === act2.unit) activityScore += 0.05;
    if (act1.activityDate === act2.activityDate) activityScore += 0.05;
    if (act1.scope === act2.scope) activityScore += 0.03;
    if (act1.supplier && act2.supplier && act1.supplier === act2.supplier) activityScore += 0.02;
    score += activityScore;
    if (activityScore > 0) {
      reasons.push(`Partial activity match (${(activityScore * 100).toFixed(0)}%)`);
    }
  }

  if (fp1.totalAmount !== undefined && fp2.totalAmount !== undefined &&
    fp1.totalAmount === fp2.totalAmount && fp1.totalAmount > 0) {
    score += 0.1;
    reasons.push(`Same total amount: ${fp1.totalAmount}`);
  }

  if (fp1.totalQuantity !== undefined && fp2.totalQuantity !== undefined &&
    fp1.totalQuantity === fp2.totalQuantity && fp1.totalQuantity > 0) {
    score += 0.05;
    reasons.push(`Same total quantity: ${fp1.totalQuantity}`);
  }

  return { score: Math.min(1.0, score), reasons };
}

function classifyDuplicate(score: number): import('./types').DuplicateClassification {
  if (score >= 1.0) return 'EXACT_DUPLICATE';
  if (score >= 0.85) return 'LIKELY_DUPLICATE';
  if (score >= 0.70) return 'POSSIBLE_DUPLICATE';
  return 'UNIQUE';
}

function isLegitimateRecurring(
  fp1: DocumentFingerprint,
  fp2: DocumentFingerprint,
  act1: import('./types').ActivitySignature,
  act2: import('./types').ActivitySignature
): boolean {
  if (fp1.invoiceDate && fp2.invoiceDate) {
    const date1 = new Date(fp1.invoiceDate);
    const date2 = new Date(fp2.invoiceDate);

    if (!isNaN(date1.getTime()) && !isNaN(date2.getTime())) {
      const diffDays = Math.abs(date1.getTime() - date2.getTime()) / (1000 * 60 * 60 * 24);

      const isMonthly = diffDays >= 28 && diffDays <= 35;
      const isQuarterly = diffDays >= 85 && diffDays <= 95;

      if (isMonthly || isQuarterly) {
        if (fp1.supplier === fp2.supplier &&
          act1.activityType === act2.activityType &&
          act1.unit === act2.unit &&
          Math.abs(act1.quantity - act2.quantity) / Math.max(act1.quantity, 1) < 0.1) {
          return true;
        }
      }
    }
  }
  return false;
}

export async function detectDuplicates(
  activities: import('./types').AIExtractedActivity[],
  context?: import('./types').AIExtractionContext
): Promise<import('./types').DuplicateDetectionResult> {
  const matches: import('./types').DuplicateMatch[] = [];

  for (const activity of activities) {
    const fp = computeDocumentFingerprint(activity);
    const actSig = {
      activityType: activity.classification.activityType,
      quantity: activity.reconstructedActivity.fields.quantity?.value as number,
      unit: String(activity.reconstructedActivity.fields.unit?.value || ''),
      activityDate: String(activity.reconstructedActivity.fields.activityDate?.value || ''),
      scope: activity.classification.scope,
      supplier: String(activity.reconstructedActivity.fields.supplier?.value || ''),
      hash: computeActivityHash(activity),
    };

    for (const [existingDocId, existingFp] of documentFingerprints.entries()) {
      if (existingDocId === fp.documentId) continue;

      for (const existingAct of existingFp.activitySignatures) {
        const { score, reasons } = calculateMatchScore(fp, existingFp, actSig, existingAct);

        if (score >= SIMILARITY_THRESHOLDS.POSSIBLE) {
          const classification = classifyDuplicate(score);
          const isRecurring = isLegitimateRecurring(fp, existingFp, actSig, existingAct);

          if (classification !== 'UNIQUE' && !isRecurring) {
            matches.push({
              existingDocumentId: existingDocId,
              existingActivityId: '',
              matchScore: score,
              matchReasons: reasons,
              classification: isRecurring ? 'LEGITIMATE_RECURRING' : classification,
            });
          }
        }
      }
    }

    documentFingerprints.set(fp.documentId, fp);
    activitySignatures.set(actSig.hash, actSig);
  }

  if (matches.length === 0) {
    return {
      classification: 'UNIQUE',
      matchedDocuments: [],
      recommendation: 'ALLOW',
    };
  }

  const maxScore = Math.max(...matches.map(m => m.matchScore));
  const classification = classifyDuplicate(maxScore);

  const hasLegitimateRecurring = matches.some(m => m.classification === 'LEGITIMATE_RECURRING');
  const finalClassification = hasLegitimateRecurring ? 'LEGITIMATE_RECURRING' : classification;

  let recommendation: 'REJECT' | 'FLAG_FOR_REVIEW' | 'ALLOW';
  if (finalClassification === 'EXACT_DUPLICATE' || finalClassification === 'LIKELY_DUPLICATE') {
    recommendation = 'REJECT';
  } else if (finalClassification === 'POSSIBLE_DUPLICATE' || finalClassification === 'LEGITIMATE_RECURRING') {
    recommendation = 'FLAG_FOR_REVIEW';
  } else {
    recommendation = 'ALLOW';
  }

  return {
    classification: finalClassification,
    matchedDocuments: matches.map(m => ({
      documentId: m.existingDocumentId,
      matchScore: m.matchScore,
      matchReasons: m.matchReasons,
    })),
    recommendation,
  };
}

export function registerDocument(
  activity: import('./types').AIExtractedActivity,
  fileBuffer?: Buffer
): DocumentFingerprint {
  const fp = computeDocumentFingerprint(activity, fileBuffer);
  documentFingerprints.set(fp.documentId, fp);
  return fp;
}

export function registerActivity(activity: import('./types').AIExtractedActivity): import('./types').ActivitySignature {
  const sig: import('./types').ActivitySignature = {
    activityType: activity.classification.activityType,
    quantity: activity.reconstructedActivity.fields.quantity?.value as number,
    unit: String(activity.reconstructedActivity.fields.unit?.value || ''),
    activityDate: String(activity.reconstructedActivity.fields.activityDate?.value || ''),
    scope: activity.classification.scope,
    supplier: String(activity.reconstructedActivity.fields.supplier?.value || ''),
    hash: computeActivityHash(activity),
  };
  activitySignatures.set(sig.hash, sig);
  return sig;
}

export function getDocumentFingerprint(documentId: string): DocumentFingerprint | undefined {
  return documentFingerprints.get(documentId);
}

export function getActivitySignature(hash: string): import('./types').ActivitySignature | undefined {
  return activitySignatures.get(hash);
}

export function clearFingerprints(): void {
  documentFingerprints.clear();
  activitySignatures.clear();
}

export function findPotentialDuplicates(
  activity: import('./types').AIExtractedActivity,
  threshold: number = SIMILARITY_THRESHOLDS.POSSIBLE
): { documentId: string; score: number; reasons: string[] }[] {
  const fp = computeDocumentFingerprint(activity);
  const actSig = {
    activityType: activity.classification.activityType,
    quantity: activity.reconstructedActivity.fields.quantity?.value as number,
    unit: String(activity.reconstructedActivity.fields.unit?.value || ''),
    activityDate: String(activity.reconstructedActivity.fields.activityDate?.value || ''),
    scope: activity.classification.scope,
    supplier: String(activity.reconstructedActivity.fields.supplier?.value || ''),
    hash: computeActivityHash(activity),
  };

  const matches: { documentId: string; score: number; reasons: string[] }[] = [];

  for (const [docId, existingFp] of documentFingerprints.entries()) {
    if (docId === fp.documentId) continue;

    for (const existingAct of existingFp.activitySignatures) {
      const { score, reasons } = calculateMatchScore(fp, existingFp, actSig, existingAct);

      if (score >= threshold) {
        matches.push({ documentId: docId, score, reasons });
      }
    }
  }

  return matches.sort((a, b) => b.score - a.score);
}

export function isDuplicateAllowed(
  activity: import('./types').AIExtractedActivity,
  context: { allowRecurringInvoices?: boolean; strictMode?: boolean } = {}
): { allowed: boolean; reason: string; classification: import('./types').DuplicateClassification } {
  const matches = findPotentialDuplicates(activity);

  if (matches.length === 0) {
    return { allowed: true, reason: 'No duplicates found', classification: 'UNIQUE' };
  }

  const bestMatch = matches[0];
  const classification = classifyDuplicate(bestMatch.score);

  if (bestMatch.score >= SIMILARITY_THRESHOLDS.EXACT) {
    return {
      allowed: false,
      reason: `Exact duplicate detected: ${bestMatch.reasons.join(', ')}`,
      classification: 'EXACT_DUPLICATE',
    };
  }

  if (bestMatch.score >= SIMILARITY_THRESHOLDS.LIKELY) {
    if (context.strictMode) {
      return {
        allowed: false,
        reason: `Likely duplicate detected: ${bestMatch.reasons.join(', ')}`,
        classification: 'LIKELY_DUPLICATE',
      };
    }
    return {
      allowed: true,
      reason: `Likely duplicate flagged for review: ${bestMatch.reasons.join(', ')}`,
      classification: 'LIKELY_DUPLICATE',
    };
  }

  if (bestMatch.score >= SIMILARITY_THRESHOLDS.POSSIBLE) {
    const activitySig = {
      activityType: activity.classification.activityType,
      quantity: activity.reconstructedActivity.fields.quantity?.value as number,
      unit: String(activity.reconstructedActivity.fields.unit?.value || ''),
      activityDate: String(activity.reconstructedActivity.fields.activityDate?.value || ''),
      scope: activity.classification.scope,
      supplier: String(activity.reconstructedActivity.fields.supplier?.value || ''),
      hash: computeActivityHash(activity),
    };

    for (const match of matches) {
      const existingFp = documentFingerprints.get(match.documentId);
      if (existingFp) {
        for (const existingAct of existingFp.activitySignatures) {
          const fp = computeDocumentFingerprint(activity);
          if (isLegitimateRecurring(fp, existingFp, activitySig, existingAct)) {
            return {
              allowed: true,
              reason: `Legitimate recurring invoice detected (${match.reasons.join(', ')})`,
              classification: 'LEGITIMATE_RECURRING',
            };
          }
        }
      }
    }

    return {
      allowed: true,
      reason: `Possible duplicate flagged for review: ${bestMatch.reasons.join(', ')}`,
      classification: 'POSSIBLE_DUPLICATE',
    };
  }

  return { allowed: true, reason: 'No significant duplicates', classification: 'UNIQUE' };
}

export function resetDuplicateCache(): void {
  documentFingerprints.clear();
  activitySignatures.clear();
}

export function getDuplicateStats(): {
  totalDocuments: number;
  totalActivities: number;
  avgActivitiesPerDoc: number;
} {
  let totalActivities = 0;
  for (const fp of documentFingerprints.values()) {
    totalActivities += fp.activitySignatures.length;
  }
  return {
    totalDocuments: documentFingerprints.size,
    totalActivities,
    avgActivitiesPerDoc: documentFingerprints.size > 0 ? totalActivities / documentFingerprints.size : 0,
  };
}