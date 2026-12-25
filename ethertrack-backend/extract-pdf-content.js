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

async function extractAll() {
  const files = [
    'ethertrack_ghg-protocol_FY2024_Test_Corporation_Ltd.pdf',
    'ethertrack_brsr_FY2024_Test_Corporation_Ltd.pdf',
    'ethertrack_cdp_FY2024_Test_Corporation_Ltd.pdf',
    'ethertrack_tcfd_FY2024_Test_Corporation_Ltd.pdf',
    'ethertrack_gri_FY2024_Test_Corporation_Ltd.pdf',
  ];

  for (const file of files) {
    const filepath = path.join(artifactsDir, file);
    const text = await extractText(filepath);
    
    const outPath = path.join(artifactsDir, file.replace('.pdf', '_fulltext.txt'));
    fs.writeFileSync(outPath, text);
    
    console.log(`\n=== ${file} ===`);
    console.log(`Length: ${text.length} chars`);
    console.log(`Saved to: ${outPath}`);
    
    // Print first 3000 chars
    console.log(`\n--- FIRST 3000 CHARS ---`);
    console.log(text.substring(0, 3000));
    console.log(`\n--- LAST 1000 CHARS ---`);
    console.log(text.slice(-1000));
  }
}

extractAll().catch(console.error);