import fs from 'fs';
const content = fs.readFileSync('src/services/ingestion/ai/twoPassExtractor.ts', 'utf8');
const lines = content.split('\n');
for (const lineNum of [517, 518, 519, 815, 816, 817]) {
  const line = lines[lineNum - 1];
  console.log('Line', lineNum, ':');
  for (let j = 0; j < line.length; j++) {
    const c = line[j];
    const code = c.charCodeAt(0);
    console.log('  [' + j + '] ' + JSON.stringify(c) + ' (' + code + ')');
  }
}