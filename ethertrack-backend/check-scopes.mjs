import { EXAMPLES_BY_SPLIT } from './src/services/ai/benchmark/data/gold/gold-dataset-v2.ts';

for (const split of ['test', 'holdout']) {
  for (const ex of EXAMPLES_BY_SPLIT[split]) {
    for (const activity of ex.activities) {
      console.log(activity.canonicalActivity, activity.scope);
    }
  }
}