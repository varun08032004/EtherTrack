const { PDFParse } = require('pdf-parse');
const fs = require('fs');
const path = require('path');

const artifactsDir = path.join(__dirname, 'artifacts', 'report-verification');

async function extractText(filepath) {
  const buffer = fs.readFileSync(filepath);
  const parser = new PDFParse({ data: buffer });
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

  console.log('=== PDF Content Verification ===\n');
  
  for (const file of files) {
    const filepath = path.join(artifactsDir, file);
    const text = await extractText(filepath);
    
    console.log(`\n--- ${file} ---`);
    console.log(`Length: ${text.length} chars`);
    
    // Check for emissions data
    const scope1Match = text.match(/Scope\s*1[:\s]*([\d.,]+)/i);
    const scope2Match = text.match(/Scope\s*2[:\s]*([\d.,]+)/i);
    const scope3Match = text.match(/Scope\s*3[:\s]*([\d.,]+)/i);
    const totalMatch = text.match(/Total[:\s]*([\d.,]+)/i);
    
    if (scope1Match) console.log(`  Scope 1: ${scope1Match[1]}`);
    if (scope2Match) console.log(`  Scope 2: ${scope2Match[1]}`);
    if (scope3Match) console.log(`  Scope 3: ${scope3Match[1]}`);
    if (totalMatch) console.log(`  Total: ${totalMatch[1]}`);
    
    // Check for 72.7 (our expected Scope 2 value)
    if (text.includes('72.7') || text.includes('72,7')) {
      console.log(`  ✓ Contains 72.7 (expected Scope 2)`);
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