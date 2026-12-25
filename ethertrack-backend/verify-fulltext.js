const pdf = require('pdf-parse');
const fs = require('fs');
const path = require('path');

const artifactsDir = path.join(__dirname, 'artifacts', 'report-verification');

async function extractText(filepath) {
  const buffer = fs.readFileSync(filepath);
  const parser = new pdf.PDFParse({ data: buffer });
  const data = await parser.getText();
  return data.text;
}

async function verify() {
  // Check GHG Protocol report in detail
  const filepath = path.join(artifactsDir, 'ethertrack_ghg-protocol_FY2024_Test_Corporation_Ltd.pdf');
  const text = await extractText(filepath);
  
  console.log('=== GHG Protocol Report - Full Text ===\n');
  console.log(text);
  
  console.log('\n\n=== BRSR Report - Full Text (first 10000 chars) ===\n');
  const brsrPath = path.join(artifactsDir, 'ethertrack_brsr_FY2024_Test_Corporation_Ltd.pdf');
  const brsrText = await extractText(brsrPath);
  console.log(brsrText.substring(0, 10000));
}

verify().catch(console.error);