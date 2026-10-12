const fs = require('fs');
const content = fs.readFileSync('C:\\Users\\ASUS\\Desktop\\EtherTrack\\ethertrack-backend\\src\\services\\ingestion\\ai\\pass2Extractor.ts', 'utf8');
const lines = content.split('\n');
for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  // Find regex literals
  const regexMatches = line.match(/\/[^\/]*\//g) || [];
  for (const r of regexMatches) {
    if (r.includes('{') || r.includes('}')) {
      console.log('Line ' + (i+1) + ': Regex with brace: ' + r);
    }
  }
}