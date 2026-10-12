const fs = require('fs');
const filePath = 'C:\\Users\\ASUS\\Desktop\\EtherTrack\\ethertrack-backend\\src\\services\\ingestion\\ai\\pass2Extractor.ts';
const content = fs.readFileSync(filePath, 'utf8');

// Add a closing brace at the end
const newContent = content.trimEnd() + '\n}\n';
fs.writeFileSync(filePath, newContent);
console.log('Added closing brace at end');