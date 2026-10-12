import fs from 'fs';
const content = fs.readFileSync('src/services/ingestion/ai/twoPassExtractor.ts', 'utf8');
const lines = content.split('\n');

const templateLines = [216, 244, 249, 273, 401, 473, 529, 536, 555, 567, 585, 654, 803, 804, 884, 914, 1128, 1170, 1215, 1231, 1249];

for (const lineNum of templateLines) {
  const line = lines[lineNum - 1];
  if (line.includes('{') && line.includes('}')) {
    console.log('Line', lineNum, 'has braces:', line.trim().substring(0, 150));
  }
}