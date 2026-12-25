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

  console.log('=== Detailed PDF Content Verification ===\n');
  
  for (const file of files) {
    const filepath = path.join(artifactsDir, file);
    const text = await extractText(filepath);
    
    console.log(`\n--- ${file} ---`);
    console.log(`Length: ${text.length} chars`);
    
    // Search for specific emission values
    const searchPatterns = [
      { label: 'Scope 1', pattern: /Scope\s*1[:\s]*([\d.,]+)/gi },
      { label: 'Scope 2', pattern: /Scope\s*2[:\s]*([\d.,]+)/gi },
      { label: 'Scope 3', pattern: /Scope\s*3[:\s]*([\d.,]+)/gi },
      { label: 'Total', pattern: /Total[:\s]*([\d.,]+)/gi },
      { label: '0.221735 (Scope 2 expected)', pattern: /0\.221735/gi },
      { label: '0.0727 (100 kWh expected)', pattern: /0\.0727/gi },
      { label: '440.76 (Scope 1 expected)', pattern: /440\.76/gi },
      { label: '9.725 (Scope 3 expected)', pattern: /9\.725/gi },
    ];
    
    for (const { label, pattern } of searchPatterns) {
      const matches = [...text.matchAll(pattern)];
      if (matches.length > 0) {
        console.log(`  ${label}: Found ${matches.length} time(s) - values: ${matches.map(m => m[1] || m[0]).join(', ')}`);
      }
    }
    
    // Check for key phrases
    if (text.includes('CEA V20.0')) console.log(`  ✓ Contains CEA V20.0`);
    if (text.includes('0.727')) console.log(`  ✓ Contains grid EF 0.727`);
    if (text.includes('IMF WEO')) console.log(`  ✓ Contains IMF WEO reference`);
    if (text.includes('27.3')) console.log(`  ✓ Contains PPP rate 27.3`);
  }
  
  console.log('\n=== Verification Complete ===');
}

verify().catch(console.error);