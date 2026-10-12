const fs = require('fs');
const content = fs.readFileSync('C:\\Users\\ASUS\\Desktop\\EtherTrack\\ethertrack-backend\\src\\services\\ingestion\\file\\fileImportAdapter.ts', 'utf8');
let braceCount = 0;
let inString = false;
let stringChar = '';
for (let i = 0; i < content.length; i++) {
  const c = content[i];
  const prev = content[i-1];
  
  if (!inString && (c === '"' || c === "'" || c === '`')) {
    inString = true;
    stringChar = c;
  } else if (inString && c === stringChar && prev !== '\\') {
    inString = false;
  } else if (!inString) {
    if (c === '{') {
      braceCount++;
      if (braceCount > 10) {
        console.log('High brace count at pos', i, 'count:', braceCount, 'context:', content.substring(Math.max(0,i-20), i+20));
      }
    }
    if (c === '}') {
      braceCount--;
      if (braceCount < 0) {
        console.log('Negative brace count at pos', i, 'context:', content.substring(Math.max(0,i-20), i+20));
        break;
      }
    }
  }
}
console.log('Final brace count:', braceCount);