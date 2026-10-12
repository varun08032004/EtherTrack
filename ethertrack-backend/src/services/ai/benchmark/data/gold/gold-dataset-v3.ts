/**
 * Carbon AI Gold Dataset v3.0 - Expanded Realistic Examples
 * 
 * This file contains carefully crafted ground truth examples representing
 * realistic Indian enterprise carbon documents with proper annotations.
 * 
 * Dataset Composition:
 * - 22 original examples from v2 (19 real + 3 adversarial)
 * - 252 new synthetic examples (9 categories × 28 each)
 * - Total: 274 examples, ~289 activities
 * - Split: 70% train, 15% validation, 15% test
 * - Synthetic proportion: 92% (252/274)
 * - Real/Adversarial: 8% (22/274)
 */

import { GoldExample, GoldDataset, DocumentType, DatasetStatistics } from './schema';
import { EXAMPLES_BY_SPLIT as V2_EXAMPLES_BY_SPLIT } from './gold-dataset-v2';
import { fileURLToPath } from 'url';
import * as fs from 'fs';
import * as path from 'path';

// Load new examples from JSON file
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const newExamplesPath = path.join(__dirname, 'gold-dataset-new.json');
const newExamplesContent = fs.readFileSync(newExamplesPath, 'utf-8');
const NEW_EXAMPLES: GoldExample[] = JSON.parse(newExamplesContent);

// Combine v2 examples (22) with new examples (252)
// V2_EXAMPLES_BY_SPLIT contains train, validation, test, holdout arrays
const V2_EXAMPLES: GoldExample[] = [
  ...V2_EXAMPLES_BY_SPLIT.train,
  ...V2_EXAMPLES_BY_SPLIT.validation,
  ...V2_EXAMPLES_BY_SPLIT.test,
  ...V2_EXAMPLES_BY_SPLIT.holdout
];

// Combine v2 examples (22) with new examples (252)
const EXAMPLES: GoldExample[] = [
  ...V2_EXAMPLES,
  ...NEW_EXAMPLES
];

// Build dataset
const dataset: GoldDataset = {
  version: '3.0.0',
  createdAt: new Date().toISOString(),
  description: 'Carbon AI Gold Dataset v3.0 - Expanded realistic Indian enterprise carbon documents with full ground truth annotations (22 real/adversarial + 252 synthetic)',
  examples: EXAMPLES,
  splits: {
    train: EXAMPLES.filter(e => e.split === 'train').map(e => e.id),
    validation: EXAMPLES.filter(e => e.split === 'validation').map(e => e.id),
    test: EXAMPLES.filter(e => e.split === 'test').map(e => e.id),
    holdout: EXAMPLES.filter(e => e.split === 'holdout').map(e => e.id),
  },
  statistics: {
    totalExamples: EXAMPLES.length,
    totalActivities: EXAMPLES.reduce((sum, e) => sum + e.activities.length, 0),
    byDocumentType: {} as Record<DocumentType, number>,
    byScope: { 1: 0, 2: 0, 3: 0 },
    byDifficulty: { easy: 0, medium: 0, hard: 0, expert: 0 },
    bySource: { real: 0, synthetic: 0, adversarial: 0 },
    multiActivityExamples: 0,
    avgActivitiesPerDoc: 0,
    unitDistribution: {},
    supplierDistribution: {},
    geographyDistribution: {},
  },
};

// Compute statistics
for (const ex of EXAMPLES) {
  dataset.statistics.byDocumentType[ex.document.documentType] = 
    (dataset.statistics.byDocumentType[ex.document.documentType] || 0) + 1;
  dataset.statistics.byDifficulty[ex.difficulty]++;
  dataset.statistics.bySource[ex.source]++;
  if (ex.document.isMultiActivity) dataset.statistics.multiActivityExamples++;
  
  for (const act of ex.activities) {
    dataset.statistics.byScope[act.scope]++;
    dataset.statistics.unitDistribution[act.canonicalUnit] = 
      (dataset.statistics.unitDistribution[act.canonicalUnit] || 0) + 1;
    if (act.supplier) {
      dataset.statistics.supplierDistribution[act.supplier] = 
        (dataset.statistics.supplierDistribution[act.supplier] || 0) + 1;
    }
    dataset.statistics.geographyDistribution[act.geography] = 
      (dataset.statistics.geographyDistribution[act.geography] || 0) + 1;
  }
}
dataset.statistics.avgActivitiesPerDoc = dataset.statistics.totalActivities / dataset.statistics.totalExamples;

// Export
export { dataset as GOLD_DATASET_V3 };
export const EXAMPLES_BY_SPLIT = {
  train: EXAMPLES.filter(e => e.split === 'train'),
  validation: EXAMPLES.filter(e => e.split === 'validation'),
  test: EXAMPLES.filter(e => e.split === 'test'),
  holdout: EXAMPLES.filter(e => e.split === 'holdout'),
};