import { EXAMPLES_BY_SPLIT } from './src/services/ai/benchmark/data/gold/gold-dataset-v2.ts';

const testActivities = [];
for (const split of ['test', 'holdout']) {
  for (const ex of EXAMPLES_BY_SPLIT[split]) {
    for (const activity of ex.activities) {
      testActivities.push({
        activity: activity.canonicalActivity,
        geography: activity.geography,
        unit: activity.canonicalUnit,
        date: activity.activityDate || ex.document.documentDate || '2024-01-01',
        scope: activity.scope,
      });
    }
  }
}

testActivities.forEach(a => console.log(a.activity, a.scope, a.geography, a.unit));