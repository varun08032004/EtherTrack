const fs = require('fs');
const content = fs.readFileSync('C:\\Users\\ASUS\\Desktop\\EtherTrack\\test2.ts', 'utf8');

// Test 3: Remove the for loop at evidenceSpans
const lines = content.split('\n');
const output = [];
let skip = false;
let braceLevel = 0;
let inTargetFor = false;

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  
  // Detect the for loop we want to remove
  if (line.includes('if (!output.evidenceSpans) output.evidenceSpans = [];')) {
    inTargetFor = true;
    skip = true;
    continue;
  }
  
  if (inTargetFor) {
    // Count braces to know when the for loop ends
    for (const c of line) {
      if (c === '{') braceLevel++;
      if (c === '}') braceLevel--;
    }
    
    if (braceLevel === 0 && line.trim() === '}') {
      // This closes the for loop
      inTargetFor = false;
      skip = false;
      continue;
    }
    continue;
  }
  
  output.push(line);
}

fs.writeFileSync('C:\\Users\\ASUS\\Desktop\\EtherTrack\\test3.ts', output.join('\n'));
console.log('Test 3 written, lines:', output.length);