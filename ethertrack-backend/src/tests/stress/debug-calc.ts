import 'dotenv/config';
import { FileImportAdapter } from '../../../src/services/ingestion/file/fileImportAdapter.js';
import { generateStressDataset, createBenchmarkConfig, generateCsvContent } from '../stress/data-generator.js';
import { createHash } from 'crypto';

async function main() {
  const adapter = new FileImportAdapter();
  await adapter.initialize();
  
  const config = createBenchmarkConfig(10);
  const dataset = generateStressDataset(config);
  const csvContent = generateCsvContent(dataset);
  const fileBuffer = Buffer.from(csvContent, 'utf8');
  
  const options = {
    organizationId: '00000000-0000-0000-0000-000000000001',
    userId: '00000000-0000-0000-0000-000000000002',
    idempotencyKey: 'debug-test',
    metadata: { fileName: 'debug.csv' }
  };
  
  const result = await adapter.processFile({
    fileName: 'debug.csv',
    fileBuffer,
    mimeType: 'text/csv',
    options
  });
  
  console.log('Total:', result.totalRows);
  console.log('Calculated:', result.calculatedRows);
  console.log('Failed:', result.failedRows);
  console.log('Rejected:', result.rejectedRows);
  console.log('Review:', result.reviewRequiredRows);
  
  // Show first few failures
  result.calculationResults?.slice(0, 10).forEach((r: any, i: number) => {
    if (r.status === 'FAILED' || r.status === 'REJECTED' || r.status === 'REVIEW_REQUIRED') {
      console.log(`Row ${r.rowNumber} (${r.status}): ${r.errors?.map((e: any) => e.message).join('; ')}`);
      if (r.warnings?.length) {
        console.log(`  Warnings: ${r.warnings.map((w: any) => w.message).join('; ')}`);
      }
    }
  });
  
  // Also show calculated ones
  const calc = result.calculationResults?.filter((r: any) => r.status === 'CALCULATED');
  console.log('\nCalculated rows:', calc?.length || 0);
  calc?.slice(0, 3).forEach((r: any) => {
    console.log(`Row ${r.rowNumber}: CO2e = ${r.co2e || 'N/A'}`);
  });
  
  await adapter.shutdown?.();
}

main().catch(console.error);