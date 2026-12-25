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
  
  console.log('=== GHG Protocol Report - Detailed Verification ===\n');
  
  // Check factor sources in Section 3
  const section3Match = text.match(/SECTION 3 — EMISSION ACTIVITIES DETAIL([\s\S]*?)SECTION 4/);
  if (section3Match) {
    console.log('--- Section 3: Emission Activities Detail ---');
    console.log(section3Match[1].substring(0, 1500));
  }
  
  // Check Scope 3 category breakdown
  const section4Match = text.match(/SECTION 4 — SCOPE 3 CATEGORY BREAKDOWN([\s\S]*?)SECTION 5/);
  if (section4Match) {
    console.log('\n--- Section 4: Scope 3 Category Breakdown ---');
    console.log(section4Match[1].substring(0, 1500));
  }
  
  // Check uncertainty table
  const uncertaintyMatch = text.match(/QUANTIFICATION UNCERTAINTY([\s\S]*?)VERIFICATION/);
  if (uncertaintyMatch) {
    console.log('\n--- Uncertainty Table ---');
    console.log(uncertaintyMatch[1].substring(0, 1500));
  }
  
  // Check BRSR report for populated data
  const brsrPath = path.join(artifactsDir, 'ethertrack_brsr_FY2024_Test_Corporation_Ltd.pdf');
  const brsrText = await extractText(brsrPath);
  
  console.log('\n=== BRSR Report - Key Content Check ===');
  const checks = [
    'Test Corporation Ltd',
    'U12345MH2020PLC123456',
    'Rajesh Kumar',
    'Chief Sustainability Officer',
    'Business Ethics',
    'Product Safety',
    'Human Rights',
    'Stakeholder Engagement',
    'Environmental Management',
    'Public Policy',
    'Inclusive Growth',
    'Customer Value',
    'Net Zero by 2050',
    'SBTi',
    'RE100',
    'Water Positive',
    'Zero Waste',
    'Solvent recovery',
    'Catalyst regeneration',
    'ZLD',
    'Rainwater harvesting',
    '85000',
    '72000',
    '1250000',
    '85% recovery',
    'Packaging take-back'
  ];
  
  for (const check of checks) {
    const found = brsrText.includes(check);
    console.log(`  ${found ? '✓' : '✗'} ${check}`);
  }
}

verify().catch(console.error);