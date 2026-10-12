import 'dotenv/config';
import * as fs from 'fs';
import * as path from 'path';

const filePath = path.join(process.cwd(), 'src/services/ai/benchmark/data/gold/gold-dataset-v2.ts');
const content = fs.readFileSync(filePath, 'utf-8');

// Count examples
const idMatches = content.match(/id: 'gold-/g);
console.log('Current examples:', idMatches ? idMatches.length : 0);

// Count by split
const splits = ['train', 'validation', 'test', 'holdout'];
for (const split of splits) {
  const splitMatches = content.match(new RegExp(`split: '${split}'`, 'g'));
  console.log(`${split}: ${splitMatches ? splitMatches.length : 0}`);
}

// Count activities
const activityMatches = content.match(/activityId: 'gold-/g);
console.log('Current activities:', activityMatches ? activityMatches.length : 0);