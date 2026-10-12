const fs = require('fs');
const content = fs.readFileSync('C:\\Users\\ASUS\\Desktop\\EtherTrack\\ethertrack-backend\\src\\services\\ingestion\\ai\\pass2Extractor.ts', 'utf8');

// Create a minimal version with just interfaces and function signature
const lines = content.split('\n');
let inFunction = false;
let braceCount = 0;
const output = [];

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  
  // Check for function start
  if (line.includes('export async function extractActivityPass2')) {
    inFunction = true;
  }
  
  if (inFunction) {
    // Count braces in this line
    for (const c of line) {
      if (c === '{') braceCount++;
      if (c === '}') braceCount--;
    }
    
    // If we're back to 0 braces (function closed), stop including
    if (braceCount === 0 && line.trim() === '}') {
      output.push(line);
      break;
    }
  }
  
  output.push(line);
}

console.log('Minimal version:');
console.log(output.join('\n'));

// Write to temp file
fs.writeFileSync('C:\\Users\\ASUS\\Desktop\\EtherTrack\\test_minimal.ts', output.join('\n'));