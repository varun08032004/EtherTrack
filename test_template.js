const fs = require('fs');
const content = fs.readFileSync('C:\\Users\\ASUS\\Desktop\\EtherTrack\\test_minimal.ts', 'utf8');

// Test 1: Remove template literal, replace with simple string
const test1 = content.replace(
  /const userMessage = `[\s\S]*?`;/,
  "const userMessage = 'test';"
);

fs.writeFileSync('C:\\Users\\ASUS\\Desktop\\EtherTrack\\test1.ts', test1);
console.log('Test 1 written');