const fs = require('fs');
const content = fs.readFileSync('C:\\Users\\ASUS\\Desktop\\EtherTrack\\ethertrack-backend\\src\\services\\ingestion\\file\\fileImportAdapter.ts', 'utf8');
let braceCount = 0;
let inString = false;
let stringChar = '';
let lineNum = 1;
for (let i = 0; i < content.length; i++) {
  const c = content[i];
  const prev = content[i-1];
  
  if (c === '\n') lineNum++;
  
  if (!inString && (c === '"' || c === "'" || c === '`')) {
    inString = true;
    stringChar = c;
  } else if (inString && c === stringChar && prev !== '\\') {
    inString = false;
  } else if (!inString) {
    if (c === '{') {
      braceCount++;
      if (braceCount > 5) {
        const lineStart = content.lastIndexOf('\n', i) + 1;
        const lineEnd = content.indexOf('\n', i);
        const line = content.substring(lineStart, lineEnd > lineStart ? lineEnd : lineStart + 80);
        console.log('High brace count at line', lineNum, 'count:', braceCount, 'context:', line.trim().substring(0, 80));
      }
    }
    if (c === '}') {
      braceCount--;
    }
  }
}
console.log('Final brace count:', braceCount);