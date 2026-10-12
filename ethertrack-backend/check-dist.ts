import { EXAMPLES_BY_SPLIT } from './src/services/ai/benchmark/data/gold/gold-dataset-v3';

for (const [splitName, examples] of Object.entries(EXAMPLES_BY_SPLIT)) {
  const counts: Record<string, number> = {};
  for (const ex of examples) {
    counts[ex.document.documentType] = (counts[ex.document.documentType] || 0) + 1;
  }
  console.log(`${splitName}:`, JSON.stringify(counts, null, 2));
}