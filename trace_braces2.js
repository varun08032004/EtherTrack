const fs = require('fs');
const content = fs.readFileSync('C:\\Users\\ASUS\\Desktop\\EtherTrack\\ethertrack-backend\\src\\services\\ingestion\\ai\\pass2Extractor.ts', 'utf8');
const lines = content.split('\n');
let braceCount = 0;
let inString = false;
let stringChar = '';

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  for (let j = 0; j < line.length; j++) {
    const c = line[j];
    const prev = line[j-1];
    
    if (!inString && (c === '"' || c === "'" || c === '`')) {
      inString = true;
      stringChar = c;
    } else if (inString && c === stringChar && prev !== '\\') {
      inString = false;
    } else if (!inString) {
      if (c === '{') braceCount++;
      if (c === '}') braceCount--;
    }
  }
  if (braceCount !== 0 || line.trim().startsWith('if') || line.trim().startsWith('for') || line.trim().startsWith('}') || line.trim().startsWith('else')) {
    console.log((i+1) + ' (braceCount=' + braceCount + '): ' + line.trim().substring(0, 100));
  }
}
console.log('Final braceCount:', braceCount);