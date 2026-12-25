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
  const files = [
    'ethertrack_ghg-protocol_FY2024_Test_Corporation_Ltd.pdf',
    'ethertrack_brsr_FY2024_Test_Corporation_Ltd.pdf',
    'ethertrack_cdp_FY2024_Test_Corporation_Ltd.pdf',
    'ethertrack_tcfd_FY2024_Test_Corporation_Ltd.pdf',
    'ethertrack_gri_FY2024_Test_Corporation_Ltd.pdf',
  ];

  console.log('=== Scope 2 Verification ===\n');
  
  for (const file of files) {
    const filepath = path.join(artifactsDir, file);
    const text = await extractText(filepath);
    
    console.log(`\n--- ${file} ---`);
    
    // Search for Scope 2 related patterns
    const patterns = [
      /0\.\d{2,}/g,  // Small decimal values
      /0\.22\d*/g,   // 0.22...
      /Scope\s*2/gi,
      /Electricity/gi,
      /Purchased\s*Electricity/gi,
    ];
    
    for (const pattern of patterns) {
      const matches = [...text.matchAll(pattern)];
      if (matches.length > 0) {
        console.log(`  Pattern ${pattern}: Found ${matches.length} - ${matches.slice(0,5).map(m => m[0]).join(', ')}`);
      }
    }
    
    // Print a section around "Scope 2" if found
    const scope2Index = text.toLowerCase().indexOf('scope 2');
    if (scope2Index >= 0) {
      const start = Math.max(0, scope2Index - 100);
      const end = Math.min(text.length, scope2Index + 200);
      console.log(`  Context around "Scope 2": ...${text.substring(start, end)}...`);
    }
  }
  
  console.log('\n=== Verification Complete ===');
}

verify().catch(console.error);