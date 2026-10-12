const fs = require('fs');
const content = fs.readFileSync('C:\\Users\\ASUS\\Desktop\\EtherTrack\\ethertrack-backend\\src\\services\\ingestion\\ai\\pass2Extractor.ts', 'utf8');
const lines = content.split('\n');
for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  // Find string literals with braces
  const singleQuoteStrings = line.match(/'[^']*'/g) || [];
  const doubleQuoteStrings = line.match(/"[^"]*"/g) || [];
  const templateStrings = line.match(/`[^`]*`/g) || [];
  const allStrings = [...singleQuoteStrings, ...doubleQuoteStrings, ...templateStrings];
  for (const s of allStrings) {
    if (s.includes('{') || s.includes('}')) {
      console.log('Line ' + (i+1) + ': String with brace: ' + s);
    }
  }
}