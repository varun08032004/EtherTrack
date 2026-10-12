const fs = require('fs');
const content = fs.readFileSync('C:\\Users\\ASUS\\Desktop\\EtherTrack\\test3.ts', 'utf8');
let braceCount = 0;
let inString = false;
let stringChar = '';
let lineNum = 1;
let lastOpenPos = -1;
let lastOpenLine = -1;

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
      lastOpenPos = i;
      lastOpenLine = lineNum;
    }
    if (c === '}') {
      braceCount--;
    }
  }
}
console.log('Final brace count:', braceCount);
console.log('Last unclosed brace at line:', lastOpenLine, 'pos:', lastOpenPos);
if (lastOpenPos >= 0) {
  console.log('Context:', JSON.stringify(content.substring(Math.max(0,lastOpenPos-30), lastOpenPos+30)));
}