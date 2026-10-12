import fs from 'fs';
const content = fs.readFileSync('src/services/ingestion/ai/twoPassExtractor.ts', 'utf8');
const lines = content.split('\n');
for (let i = 384; i < 415; i++) {
  const line = lines[i];
  if (line.includes('`')) {
    console.log('Line', i+1, 'has backtick:', line.trim().substring(0, 100));
  }
}