const { buildCDPHTML, buildTCFDHTML } = require('./services/pdfGenerator');

const testData = {
  orgName: 'Test Corporation Ltd',
  year: 2024,
  profile: { company_name: 'Test Corporation Ltd', industry: 'Manufacturing', revenue_cr: 150.5, employees: 500, base_year: 2020 },
  emissions: [{ scope: 1, co2e: 440.76 }, { scope: 2, co2e: 0.221735 }, { scope: 3, co2e: 9.725 }],
  retirements: [{ amount: 50 }],
  previousYearEmissions: [],
  gridEmissionFactor: 0.727,
  gridEFVersion: 'CEA V20.0 Dec 2024',
  pppRate: 27.3,
  pppRateSource: 'IMF WEO April 2025',
  provenance: 'DEMONSTRATION',
  gri: {}
};

const cdpHtml = buildCDPHTML(testData, true);
console.log('CDP Contains DEMONSTRATION watermark:', cdpHtml.includes('DEMONSTRATION'));
console.log('CDP Contains demo-footer:', cdpHtml.includes('demo-footer'));
console.log('CDP Contains demo-watermark:', cdpHtml.includes('demo-watermark'));

const tcfdHtml = buildTCFDHTML(testData, true);
console.log('TCFD Contains DEMONSTRATION watermark:', tcfdHtml.includes('DEMONSTRATION'));
console.log('TCFD Contains demo-footer:', tcfdHtml.includes('demo-footer'));
console.log('TCFD Contains demo-watermark:', tcfdHtml.includes('demo-watermark'));