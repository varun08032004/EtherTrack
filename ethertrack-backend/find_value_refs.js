const fs = require('fs');
const content = fs.readFileSync('C:\\Users\\ASUS\\Desktop\\EtherTrack\\ethertrack-backend\\services\\pdfGenerator.js', 'utf8');
const lines = content.split('\n');
let inGRI = false;
lines.forEach((line, i) => {
  if (line.includes('const buildGRIHTML')) inGRI = true;
  if (inGRI && (line.includes('const buildBRSRHTML') || line.includes('const buildCertificateHTML'))) inGRI = false;
  if (inGRI && line.includes('${value}') && !line.includes('value}') && !line.includes('value}')) {
    console.log(i+1 + ': ' + line.trim());
  }
});