import fs from 'fs';
const content = fs.readFileSync('src/services/ingestion/ai/twoPassExtractor.ts', 'utf8');
const lines = content.split('\n');
let inTemplate = false;
let templateStart = -1;
for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  for (let j = 0; j < line.length; j++) {
    if (line[j] === '`') {
      if (!inTemplate) {
        inTemplate = true;
        templateStart = i + 1;
      } else {
        inTemplate = false;
        console.log('Template literal: lines', templateStart, '-', i+1);
        templateStart = -1;
      }
    }
  }
}
if (inTemplate) {
  console.log('UNCLOSED template literal starting at line', templateStart);
}