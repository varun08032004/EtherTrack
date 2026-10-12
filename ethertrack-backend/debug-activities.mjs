import { EXAMPLES_BY_SPLIT } from './src/services/ai/benchmark/data/gold/gold-dataset-v2.ts';

const testActivities = [];
const splits = ['test', 'holdout'];
for (const split of splits) {
  for (const ex of EXAMPLES_BY_SPLIT[split]) {
    for (const activity of ex.activities) {
      testActivities.push({
        activity: activity.canonicalActivity,
        geography: activity.geography,
        unit: activity.canonicalUnit,
        date: activity.activityDate || ex.document.documentDate || '2024-01-01',
      });
    }
  }
}

testActivities.forEach(a => console.log(a.activity, a.geography, a.unit));