import fs from 'fs';
const content = fs.readFileSync('src/services/ingestion/ai/twoPassExtractor.ts', 'utf8');
const lines = content.split('\n');
// Check lines 530-550 for multi-line template literals
let inTemplate = false;
for (let i = 530; i < 550; i++) {
  const line = lines[i];
  for (let j = 0; j < line.length; j++) {
    if (line[j] === '`') {
      if (!inTemplate) {
        inTemplate = true;
        console.log('Template START at line', i+1, ':', line.trim().substring(0, 100));
      } else {
        inTemplate = false;
        console.log('Template END at line', i+1, ':', line.trim().substring(0, 100));
      }
    }
  }
}