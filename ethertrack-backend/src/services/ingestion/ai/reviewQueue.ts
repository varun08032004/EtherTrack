import {
  IngestionReviewItem,
  ReviewReason,
  SuggestedCorrection,
  AIExtractedActivity,
  AIExtractionContext,
} from './types';

interface ReviewQueue {
  items: Map<string, IngestionReviewItem>;
  maxSize: number;
}

interface ReviewAssignment {
  reviewItemId: string;
  assignedTo: string;
  assignedAt: string;
  dueAt?: string;
}

interface ReviewMetrics {
  totalItems: number;
  pendingItems: number;
  inReviewItems: number;
  resolvedItems: number;
  rejectedItems: number;
  avgResolutionTimeHours: number;
  itemsByReason: Record<ReviewReason, number>;
  itemsByPriority: Record<string, number>;
}

const reviewQueue: ReviewQueue = {
  items: new Map(),
  maxSize: 10000,
};

const reviewAssignments = new Map<string, ReviewAssignment>();
const reviewerWorkload = new Map<string, number>();

const PRIORITY_WEIGHTS = {
  CRITICAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

const REASON_PRIORITY: Record<ReviewReason, 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'> = {
  LOW_CONFIDENCE: 'HIGH',
  AMBIGUOUS_ACTIVITY: 'HIGH',
  MISSING_QUANTITY: 'CRITICAL',
  MISSING_UNIT: 'CRITICAL',
  UNIT_INCOMPATIBLE: 'CRITICAL',
  ANOMALY_DETECTED: 'HIGH',
  DUPLICATE_SUSPECTED: 'HIGH',
  MISSING_DATE: 'HIGH',
  AMBIGUOUS_DATE: 'MEDIUM',
  MISSING_GEOGRAPHY: 'MEDIUM',
};

function generateReviewId(): string {
  return `review-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

function calculatePriority(reason: ReviewReason, confidence: number): 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' {
  const basePriority = REASON_PRIORITY[reason] || 'MEDIUM';

  // Adjust based on confidence
  if (confidence < 0.3) {
    return 'CRITICAL';
  } else if (confidence < 0.5) {
    return basePriority === 'LOW' ? 'MEDIUM' : basePriority;
  }

  return basePriority;
}

export function addToReviewQueue(
  item: Omit<IngestionReviewItem, 'ingestionId' | 'status' | 'createdAt'> & { ingestionId: string; candidateId: string }
): IngestionReviewItem {
  if (reviewQueue.items.size >= reviewQueue.maxSize) {
    // Remove oldest resolved/rejected items
    const toRemove = Array.from(reviewQueue.items.entries())
      .filter(([_, item]) => item.status === 'RESOLVED' || item.status === 'REJECTED')
      .sort((a, b) => new Date(a[1].createdAt).getTime() - new Date(b[1].createdAt).getTime())
      .slice(0, Math.floor(reviewQueue.maxSize * 0.1));

    for (const [id] of toRemove) {
      reviewQueue.items.delete(id);
    }
  }

  const priority = calculatePriority(item.reason, item.confidence?.overall ?? 0.5);
  const reviewItem: IngestionReviewItem = {
    ...item,
    ingestionId: item.ingestionId,
    candidateId: item.candidateId,
    priority,
    status: 'PENDING',
    createdAt: new Date().toISOString(),
  };

  reviewQueue.items.set(item.candidateId, reviewItem);
  return reviewItem;
}

export function getReviewItem(candidateId: string): IngestionReviewItem | undefined {
  return reviewQueue.items.get(candidateId);
}

export function getReviewItems(filters?: {
  status?: IngestionReviewItem['status'];
  priority?: IngestionReviewItem['priority'];
  reason?: ReviewReason;
  assignedTo?: string;
  limit?: number;
  offset?: number;
}): IngestionReviewItem[] {
  let items = Array.from(reviewQueue.items.values());

  if (filters?.status) {
    items = items.filter(item => item.status === filters.status);
  }
  if (filters?.priority) {
    items = items.filter(item => item.priority === filters.priority);
  }
  if (filters?.reason) {
    items = items.filter(item => item.reason === filters.reason);
  }
  if (filters?.assignedTo) {
    items = items.filter(item => item.resolution?.resolvedBy === filters.assignedTo);
  }

  // Sort by priority then creation date
  const priorityOrder = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
  items.sort((a, b) => {
    const priorityDiff = priorityOrder[a.priority] - priorityOrder[b.priority];
    if (priorityDiff !== 0) return priorityDiff;
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  });

  if (filters?.offset) {
    items = items.slice(filters.offset);
  }
  if (filters?.limit) {
    items = items.slice(0, filters.limit);
  }

  return items;
}

export function assignReviewItem(candidateId: string, reviewerId: string, dueHours?: number): boolean {
  const item = reviewQueue.items.get(candidateId);
  if (!item || item.status !== 'PENDING') return false;

  item.status = 'IN_REVIEW';
  const assignment: ReviewAssignment = {
    reviewItemId: candidateId,
    assignedTo: reviewerId,
    assignedAt: new Date().toISOString(),
    dueAt: dueHours ? new Date(Date.now() + dueHours * 3600000).toISOString() : undefined,
  };

  reviewAssignments.set(candidateId, assignment);
  reviewerWorkload.set(reviewerId, (reviewerWorkload.get(reviewerId) || 0) + 1);

  return true;
}

export function resolveReviewItem(
  candidateId: string,
  reviewerId: string,
  correctedData: Partial<import('./types').AIExtractedActivity>,
  notes?: string
): boolean {
  const item = reviewQueue.items.get(candidateId);
  if (!item || item.status !== 'IN_REVIEW') return false;

  // Verify assignment
  const assignment = reviewAssignments.get(candidateId);
  if (assignment && assignment.assignedTo !== reviewerId) {
    return false;
  }

  item.status = 'RESOLVED';
  item.resolution = {
    correctedData,
    resolvedBy: reviewerId,
    resolvedAt: new Date().toISOString(),
    notes,
  };

  // Update workload
  const workload = reviewerWorkload.get(reviewerId) || 0;
  reviewerWorkload.set(reviewerId, Math.max(0, workload - 1));

  return true;
}

export function rejectReviewItem(candidateId: string, reviewerId: string, notes?: string): boolean {
  const item = reviewQueue.items.get(candidateId);
  if (!item || item.status !== 'IN_REVIEW' && item.status !== 'PENDING') return false;

  item.status = 'REJECTED';
  item.resolution = {
    correctedData: {},
    resolvedBy: reviewerId,
    resolvedAt: new Date().toISOString(),
    notes: notes || 'Rejected during review',
  };

  return true;
}

export function getReviewMetrics(): ReviewMetrics {
  const items = Array.from(reviewQueue.items.values());

  const byReason: Record<ReviewReason, number> = {
    LOW_CONFIDENCE: 0,
    AMBIGUOUS_ACTIVITY: 0,
    MISSING_QUANTITY: 0,
    MISSING_UNIT: 0,
    UNIT_INCOMPATIBLE: 0,
    ANOMALY_DETECTED: 0,
    DUPLICATE_SUSPECTED: 0,
    MISSING_DATE: 0,
    AMBIGUOUS_DATE: 0,
    MISSING_GEOGRAPHY: 0,
  };

  const byPriority: Record<string, number> = {
    CRITICAL: 0,
    HIGH: 0,
    MEDIUM: 0,
    LOW: 0,
  };

  let totalResolutionTime = 0;
  let resolvedCount = 0;

  for (const item of items) {
    byReason[item.reason]++;
    byPriority[item.priority]++;

    if (item.status === 'RESOLVED' && item.resolution?.resolvedAt) {
      const created = new Date(item.createdAt).getTime();
      const resolved = new Date(item.resolution.resolvedAt).getTime();
      totalResolutionTime += (resolved - created) / (1000 * 60 * 60); // hours
      resolvedCount++;
    }
  }

  return {
    totalItems: items.length,
    pendingItems: items.filter(i => i.status === 'PENDING').length,
    inReviewItems: items.filter(i => i.status === 'IN_REVIEW').length,
    resolvedItems: items.filter(i => i.status === 'RESOLVED').length,
    rejectedItems: items.filter(i => i.status === 'REJECTED').length,
    avgResolutionTimeHours: resolvedCount > 0 ? totalResolutionTime / resolvedCount : 0,
    itemsByReason: byReason,
    itemsByPriority: byPriority,
  };
}

export function getReviewerWorkload(reviewerId: string): number {
  return reviewerWorkload.get(reviewerId) || 0;
}

export function getAvailableReviewers(excludeId?: string): string[] {
  // In a real implementation, this would query a user/service directory
  // For now, return from workload map
  const reviewers = Array.from(reviewerWorkload.keys());
  return excludeId ? reviewers.filter(id => id !== excludeId) : reviewers;
}

export function autoAssignReviewItem(candidateId: string): string | null {
  const item = reviewQueue.items.get(candidateId);
  if (!item || item.status !== 'PENDING') return null;

  const reviewers = getAvailableReviewers();
  if (reviewers.length === 0) return null;

  // Assign to reviewer with lowest workload
  let bestReviewer = reviewers[0];
  let minWorkload = reviewerWorkload.get(bestReviewer) || 0;

  for (const reviewer of reviewers.slice(1)) {
    const workload = reviewerWorkload.get(reviewer) || 0;
    if (workload < minWorkload) {
      minWorkload = workload;
      bestReviewer = reviewer;
    }
  }

  assignReviewItem(candidateId, bestReviewer, 24); // 24 hours due
  return bestReviewer;
}

export function getReviewQueueStats(): {
  totalItems: number;
  byStatus: Record<string, number>;
  byPriority: Record<string, number>;
  byReason: Record<string, number>;
  overdueItems: number;
  avgWaitTimeHours: number;
} {
  const items = Array.from(reviewQueue.items.values());
  const now = Date.now();

  const byStatus: Record<string, number> = {};
  const byPriority: Record<string, number> = {};
  const byReason: Record<string, number> = {};

  let overdueCount = 0;
  let totalWaitTime = 0;
  let waitCount = 0;

  for (const item of items) {
    byStatus[item.status] = (byStatus[item.status] || 0) + 1;
    byPriority[item.priority] = (byPriority[item.priority] || 0) + 1;
    byReason[item.reason] = (byReason[item.reason] || 0) + 1;

    if (item.status === 'PENDING' || item.status === 'IN_REVIEW') {
      const waitTime = (now - new Date(item.createdAt).getTime()) / (1000 * 60 * 60);
      totalWaitTime += waitTime;
      waitCount++;

      const assignment = reviewAssignments.get(item.candidateId);
      if (assignment?.dueAt && new Date(assignment.dueAt).getTime() < now) {
        overdueCount++;
      }
    }
  }

  return {
    totalItems: items.length,
    byStatus,
    byPriority,
    byReason,
    overdueItems: overdueCount,
    avgWaitTimeHours: waitCount > 0 ? totalWaitTime / waitCount : 0,
  };
}

export function createReviewItemFromActivity(
  activity: import('./types').AIExtractedActivity,
  ingestionId: string,
  context: import('./types').AIExtractionContext
): IngestionReviewItem | null {
  // Determine review reason
  let reason: import('./types').ReviewReason = 'LOW_CONFIDENCE';
  let confidence = activity.confidence.overall;

  if (activity.confidence.overall < 0.4) {
    reason = 'LOW_CONFIDENCE';
  } else if (activity.classification.alternatives.length > 0 &&
    activity.classification.confidence - activity.classification.alternatives[0].confidence < 0.15) {
    reason = 'AMBIGUOUS_ACTIVITY';
  } else if (!activity.reconstructedActivity.fields.quantity?.value) {
    reason = 'MISSING_QUANTITY';
  } else if (!activity.reconstructedActivity.fields.unit?.value) {
    reason = 'MISSING_UNIT';
  } else if (activity.anomalies.some(a => a.anomalyType === 'UNIT_ANOMALY' || a.anomalyType === 'UNIT_ANOMALY')) {
    reason = 'UNIT_INCOMPATIBLE';
  } else if (activity.anomalies.length > 0) {
    reason = 'ANOMALY_DETECTED';
  } else if (!activity.reconstructedActivity.fields.activityDate?.value) {
    reason = 'MISSING_DATE';
  } else if (activity.anomalies.some(a => a.anomalyType === 'DATE_ANOMALY')) {
    reason = 'AMBIGUOUS_DATE';
  } else if (!activity.reconstructedActivity.fields.geography?.value) {
    reason = 'MISSING_GEOGRAPHY';
  }

  const priority = calculatePriority(reason, confidence);

  // Generate suggested corrections
  const suggestedCorrections: import('./types').SuggestedCorrection[] = [];

  if (!activity.reconstructedActivity.fields.quantity?.value) {
    suggestedCorrections.push({
      field: 'quantity',
      currentValue: null,
      suggestedValue: null,
      confidence: 0.5,
      reason: 'Quantity is required for emission calculation',
    });
  }

  if (!activity.reconstructedActivity.fields.unit?.value) {
    const validUnits = getValidUnits(activity.classification.activityType);
    suggestedCorrections.push({
      field: 'unit',
      currentValue: null,
      suggestedValue: validUnits[0] || null,
      confidence: 0.7,
      reason: `Unit required. Valid units for ${activity.classification.activityType}: ${validUnits.join(', ')}`,
    });
  }

  if (activity.classification.alternatives.length > 0) {
    const alt = activity.classification.alternatives[0];
    suggestedCorrections.push({
      field: 'activityType',
      currentValue: activity.classification.activityType,
      suggestedValue: alt.activityType,
      confidence: alt.confidence,
      reason: `Alternative classification with ${(alt.confidence * 100).toFixed(0)}% confidence`,
    });
  }

  return {
    ingestionId,
    candidateId: activity.activityId,
    reason,
    extractedData: activity,
    suggestedCorrections,
    priority,
    createdAt: new Date().toISOString(),
    status: 'PENDING',
  };
}

export function getValidUnits(activityType: string): string[] {
  const unitMap: Record<string, string[]> = {
    'GRID_ELECTRICITY': ['kwh', 'mwh', 'gwh', 'units'],
    'DIESEL_COMBUSTION': ['l', 'kl', 'litres'],
    'PETROL_COMBUSTION': ['l', 'kl', 'litres'],
    'NATURAL_GAS_COMBUSTION': ['scm', 'nm3', 'm3', 'kg'],
    'LPG_COMBUSTION': ['kg', 't', 'cylinder'],
    'FUEL_OIL_COMBUSTION': ['l', 'kl', 'mt', 't'],
    'COAL_COMBUSTION': ['kg', 't', 'mt'],
    'BIOMASS_COMBUSTION': ['kg', 't', 'mt'],
    'DIESEL_MOBILE': ['l', 'kl'],
    'PETROL_MOBILE': ['l', 'kl'],
    'CNG_MOBILE': ['kg', 'scm'],
    'AVIATION_FUEL': ['l', 'kl'],
    'MARINE_FUEL': ['t', 'mt'],
    'GRID_ELECTRICITY_RENEWABLE': ['kwh', 'mwh', 'gwh'],
    'CAPTIVE_ELECTRICITY': ['kwh', 'mwh'],
    'PURCHASED_STEAM': ['t', 'kg', 'mwh'],
    'PURCHASED_HEAT': ['mwh', 'gj'],
    'PURCHASED_COOLING': ['tr', 'kwh', 'mwh'],
    'REFRIGERANT_R22': ['kg'],
    'REFRIGERANT_R410A': ['kg'],
    'REFRIGERANT_R32': ['kg'],
    'REFRIGERANT_R134A': ['kg'],
    'SF6_LEAKAGE': ['kg'],
    'CEMENT_PRODUCTION': ['t', 'mt'],
    'STEEL_PRODUCTION': ['t', 'mt'],
    'ROAD_FREIGHT': ['t', 'tonne-km'],
    'WASTE_DISPOSAL': ['t', 'kg'],
    'WATER_SUPPLY': ['m3', 'kl', 'l'],
    'REFRIGERANT_LEAKAGE': ['kg'],
  };
  return unitMap[activity] || ['kg', 'l', 'kwh'];
}

export function getReviewQueue(): ReviewQueue {
  return reviewQueue;
}

export function clearReviewQueue(): void {
  reviewQueue.items.clear();
  reviewAssignments.clear();
  reviewerWorkload.clear();
}

export function exportReviewQueue(): string {
  return JSON.stringify(Array.from(reviewQueue.items.entries()), null, 2);
}

export function importReviewQueue(data: string): number {
  try {
    const items = JSON.parse(data);
    let count = 0;
    for (const [id, item] of items) {
      reviewQueue.items.set(id, item);
      count++;
    }
    return count;
  } catch {
    return 0;
  }
}