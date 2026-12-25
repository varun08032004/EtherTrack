const { PDFParse } = require('pdf-parse');
const fs = require('fs');

async function checkAll() {
  const files = [
    'ethertrack_ghg_protocol_FY2024_Test_Corporation_Ltd_DEMONSTRATION.pdf',
    'ethertrack_brsr_core_FY2024_Test_Corporation_Ltd_DEMONSTRATION.pdf',
    'ethertrack_cdp_climate_FY2024_Test_Corporation_Ltd_DEMONSTRATION.pdf',
    'ethertrack_tcfd_FY2024_Test_Corporation_Ltd_DEMONSTRATION.pdf',
    'ethertrack_gri_FY2024_Test_Corporation_Ltd_DEMONSTRATION.pdf'
  ];
  
  for (const file of files) {
    const buffer = fs.readFileSync('C:\\Users\\ASUS\\Desktop\\EtherTrack\\ethertrack-backend\\artifacts\\report-verification\\' + file);
    const parser = new (require('pdf-parse').PDFParse)({ data: buffer, verbosity: 0 });
    const data = await parser.getText();
    console.log('=== ' + file + ' ===');
    console.log('Pages:', data.numpages);
    console.log('DEMONSTRATION:', data.text.includes('DEMONSTRATION') ? 'FOUND' : 'NOT FOUND');
    console.log('SYNTHETIC TEST DATA:', data.text.includes('SYNTHETIC TEST DATA') ? 'FOUND' : 'NOT FOUND');
    console.log('Scope 3 aggregate:', data.text.includes('aggregate only') ? 'FOUND' : 'NOT FOUND');
    console.log('Not disclosed:', data.text.includes('Not disclosed') ? 'FOUND' : 'NOT FOUND');
    console.log('---');
  }
}

checkAll().catch(console.error);