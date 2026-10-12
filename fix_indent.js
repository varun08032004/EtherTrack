const fs = require('fs');
const filePath = 'C:\\Users\\ASUS\\Desktop\\EtherTrack\\ethertrack-backend\\src\\services\\ingestion\\file\\fileImportAdapter.ts';
const content = fs.readFileSync(filePath, 'utf8');
const lines = content.split('\n');

// Fix line 596 (0-indexed: 595) - add 6 spaces indent
if (lines[595] === 'const reviewItem = {') {
  lines[595] = '      const reviewItem = {';
  fs.writeFileSync(filePath, lines.join('\n'));
  console.log('Fixed line 596 indent');
} else {
  console.log('Line 596 is:', JSON.stringify(lines[595]));
}