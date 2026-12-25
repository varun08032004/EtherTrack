const pdf = require('pdf-parse');
const fs = require('fs');
const path = require('path');

const samplesDir = path.join(__dirname, 'sample_reports');

async function extractText(filepath) {
  const buffer = fs.readFileSync(filepath);
  const parser = new pdf.PDFParse({ data: buffer });
  const data = await parser.getText();
  return data.text;
}

async function extractAll() {
  const files = [
    'Annexure_II-Updated-BRSR_p.pdf',
    'Business responsibility and sustainability reporting by listed entitiesAnnexure2_p.pdf'
  ];

  for (const file of files) {
    const filepath = path.join(samplesDir, file);
    const text = await extractText(filepath);
    
    const outPath = path.join(__dirname, 'sample_reports_extracted', file.replace('.pdf', '.txt'));
    if (!fs.existsSync(path.dirname(outPath))) {
      fs.mkdirSync(path.dirname(outPath), { recursive: true });
    }
    fs.writeFileSync(outPath, text);
    
    console.log(`\n=== ${file} ===`);
    console.log(`Length: ${text.length} chars`);
    console.log(`Saved to: ${outPath}`);
    
    // Print first 5000 chars
    console.log(`\n--- FIRST 5000 CHARS ---`);
    console.log(text.substring(0, 5000));
    console.log(`\n--- LAST 2000 CHARS ---`);
    console.log(text.slice(-2000));
  }
}

extractAll().catch(console.error);