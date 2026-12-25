const { PDFParse } = require('pdf-parse');
const fs = require('fs');
const path = require('path');

async function extractText(filepath) {
  const buffer = fs.readFileSync(filepath);
  const parser = new PDFParse();
  const data = await parser.parse(buffer);
  return { text: data.text, numpages: data.numpages };
}

async function extractAll() {
  const artifactsDir = path.join(__dirname, 'artifacts', 'report-verification');
  const files = [
    'ethertrack_ghg-protocol_FY2024_Test_Corporation_Ltd.pdf',
    'ethertrack_brsr_FY2024_Test_Corporation_Ltd.pdf',
    'ethertrack_cdp_FY2024_Test_Corporation_Ltd.pdf',
    'ethertrack_tcfd_FY2024_Test_Corporation_Ltd.pdf',
    'ethertrack_gri_FY2024_Test_Corporation_Ltd.pdf',
  ];

  for (const file of files) {
    const filepath = path.join(artifactsDir, file);
    const result = await extractText(filepath);
    
    const outPath = path.join(artifactsDir, file.replace('.pdf', '_fulltext_new.txt'));
    fs.writeFileSync(outPath, result.text);
    
    console.log('\n=== ' + file + ' ===');
    console.log('Length: ' + result.text.length + ' chars');
    console.log('Pages: ' + result.numpages);
    console.log('Saved to: ' + outPath);
    
    console.log('\n--- FIRST 3000 CHARS ---');
    console.log(result.text.substring(0, 3000));
    console.log('\n--- LAST 1000 CHARS ---');
    console.log(result.text.slice(-1000));
  }
}

extractAll().catch(console.error);