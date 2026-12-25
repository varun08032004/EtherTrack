const { PDFParse } = require('pdf-parse');
const fs = require('fs');
const path = require('path');

const artifactsDir = path.join(__dirname, 'artifacts', 'report-verification');
const outputDir = path.join(__dirname, 'artifacts', 'report-verification', 'standards-conformance', 'verification-run');

const files = [
  'ethertrack_ghg_protocol_FY2024_Test_Corporation_Ltd_DEMONSTRATION.pdf',
  'ethertrack_brsr_core_FY2024_Test_Corporation_Ltd_DEMONSTRATION.pdf',
  'ethertrack_cdp_climate_FY2024_Test_Corporation_Ltd_DEMONSTRATION.pdf',
  'ethertrack_tcfd_FY2024_Test_Corporation_Ltd_DEMONSTRATION.pdf',
  'ethertrack_gri_FY2024_Test_Corporation_Ltd_DEMONSTRATION.pdf',
];

async function extractAll() {
  for (const file of files) {
    const filepath = path.join(__dirname, 'artifacts', 'report-verification', file);
    console.log(`\n=== Processing: ${file} ===`);
    
    const buffer = fs.readFileSync(filepath);
    const parser = new PDFParse({ data: buffer, verbosity: 0 });
    const data = await parser.getText();
    
    console.log(`Pages: ${data.numpages || 'unknown'}`);
    
    // Search for key terms
    const text = data.text;
    
    const checks = [
      { label: 'DEMONSTRATION watermark', pattern: /DEMONSTRATION/i },
      { label: 'Footer warning', pattern: /NOT VERIFIED CUSTOMER DATA/i },
      { label: 'testcorp.com (placeholder)', pattern: /testcorp\.com/i },
      { label: 'POLICY NOT PUBLICLY AVAILABLE', pattern: /POLICY NOT PUBLICLY AVAILABLE/i },
      { label: 'Scope 3 aggregate only', pattern: /aggregate only|no category breakdown|Aggregate only|aggregate Scope 3 emissions only/i },
      { label: 'All 15 categories (stale)', pattern: /All 15 categories/i },
      { label: 'Scope 1 value', pattern: /440\.76/i },
      { label: 'Scope 2 value', pattern: /0\.22|0\.221735/i },
      { label: 'Scope 3 value', pattern: /9\.725|9\.73/i },
      { label: 'Gross total (450.71 or 440.98)', pattern: /450\.71|440\.98/i },
      { label: 'Retired credits', pattern: /150.*tCO|Carbon Credits Retired.*150/i },
      { label: 'Net after offsets (300.71 or 290.98)', pattern: /300\.71|290\.98|Net Emissions After Offset/i },
      { label: 'Blockchain verified', pattern: /Blockchain.?verified/i },
      { label: 'ISO 14064-3 verified', pattern: /ISO 14064-3.*VERIFIED|VERIFIED.*ISO 14064-3/i },
      { label: 'ISO 37001 certified', pattern: /ISO 37001.*certified/i },
      { label: 'ISO 14001 certified', pattern: /ISO 14001.*certified/i },
      { label: 'ISO 45001 certified', pattern: /ISO 45001.*certified/i },
      { label: 'Not disclosed (GRI)', pattern: /Not disclosed/i },
      { label: 'NIL (stale)', pattern: /\bNIL\b/i },
      { label: 'DEMONSTRATION watermark text', pattern: /DEMONSTRATION/i },
    ];
    
    console.log(`\n--- ${path.basename(file)} ---`);
    console.log(`Text length: ${text.length}`);
    
    for (const check of checks) {
      const found = check.pattern.test(text);
      console.log(`  ${found ? '✓' : '✗'} ${check.label}`);
    }
    
    // Save extracted text
    const textPath = path.join(outputDir, file.replace('.pdf', '_fulltext.txt'));
    fs.writeFileSync(textPath, text);
  }
}

extractAll().catch(console.error);