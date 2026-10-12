const fs = require('fs');
const content = fs.readFileSync('C:\\Users\\ASUS\\Desktop\\EtherTrack\\ethertrack-backend\\src\\services\\ingestion\\ai\\pass2Extractor.ts', 'utf8');
const lines = content.split('\n');
let parenCount = 0;
let bracketCount = 0;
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
      if (c === '(') parenCount++;
      if (c === ')') parenCount--;
      if (c === '[') bracketCount++;
      if (c === ']') bracketCount--;
      if (c === '{') braceCount++;
      if (c === '}') braceCount--;
    }
  }
  if (parenCount !== 0 || bracketCount !== 0 || braceCount !== 0) {
    console.log('Line ' + (i+1) + ': paren=' + parenCount + ', bracket=' + bracketCount + ', brace=' + braceCount + ' | ' + line.trim().substring(0, 80));
  }
}
console.log('Final: paren=' + parenCount + ', bracket=' + bracketCount + ', brace=' + braceCount);