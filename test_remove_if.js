const fs = require('fs');
const content = fs.readFileSync('C:\\Users\\ASUS\\Desktop\\EtherTrack\\test3.ts', 'utf8');

// Test 4: Remove the big if block for quantity normalization
const lines = content.split('\n');
const output = [];
let skip = false;
let braceLevel = 0;
let inTargetIf = false;

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  
  // Detect the if block we want to remove
  if (line.includes('const activityType = output.activityType;')) {
    inTargetIf = true;
    skip = true;
    continue;
  }
  
  if (inTargetIf) {
    // Count braces to know when the if block ends
    for (const c of line) {
      if (c === '{') braceLevel++;
      if (c === '}') braceLevel--;
    }
    
    // The if block ends before the candidateId check
    if (braceLevel === 0 && line.trim() === '}' && i+1 < lines.length && lines[i+1].includes('// Ensure candidateId')) {
      inTargetIf = false;
      skip = false;
      continue;
    }
    continue;
  }
  
  output.push(line);
}

fs.writeFileSync('C:\\Users\\ASUS\\Desktop\\EtherTrack\\test4.ts', output.join('\n'));
console.log('Test 4 written, lines:', output.length);