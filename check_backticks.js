const fs = require('fs');
const content = fs.readFileSync('C:\\Users\\ASUS\\Desktop\\EtherTrack\\ethertrack-backend\\src\\services\\ingestion\\ai\\pass2Extractor.ts', 'utf8');
const idx = content.indexOf('userMessage = `');
let backtickCount = 0;
for (let i = idx; i < content.length; i++) {
  if (content.charCodeAt(i) === 96) {
    backtickCount++;
    console.log('Backtick ' + backtickCount + ' at pos ' + i);
  }
  if (backtickCount >= 2) break;
}
console.log('Total backticks in file:', (content.match(/`/g) || []).length);