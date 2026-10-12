const fs = require('fs');
const content = fs.readFileSync('C:\\Users\\ASUS\\Desktop\\EtherTrack\\ethertrack-backend\\src\\services\\ingestion\\file\\fileImportAdapter.ts', 'utf8');
const lines = content.split('\n');
let braceCount = 0;
for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  for (let j = 0; j < line.length; j++) {
    if (line[j] === '{') braceCount++;
    if (line[j] === '}') braceCount--;
  }
  if (braceCount < 0) {
    console.log('Negative brace count at line', i+1, ':', lines[i].trim());
    break;
  }
}
console.log('Final brace count:', braceCount);