const fs = require('fs');
const content = fs.readFileSync('C:\\Users\\ASUS\\Desktop\\EtherTrack\\test3.ts', 'utf8');
// Add missing closing brace at end
const newContent = content.trimEnd() + '\n}\n';
fs.writeFileSync('C:\\Users\\ASUS\\Desktop\\EtherTrack\\test3_fixed.ts', newContent);
console.log('Fixed version written');