import 'dotenv/config';
import { getFileImportAdapter } from '../../services/ingestion/file/fileImportAdapter';
import { generateStressDataset, generateCsvContent, createBenchmarkConfig } from './data-generator';
import { FileImportOptions } from '../../services/ingestion/file/types';

async function main() {
  console.log('Testing file import adapter with generated CSV...');
  
  const records = generateStressDataset(createBenchmarkConfig(10));
  const csvContent = generateCsvContent(records);
  const fileBuffer = Buffer.from(csvContent, 'utf8');
  
  console.log(`Generated CSV: ${fileBuffer.length} bytes, ${records.length} rows`);
  console.log('First 500 chars of CSV:');
  console.log(csvContent.substring(0, 500));
  
  const options: FileImportOptions = {
    organizationId: '00000000-0000-0000-0000-000000000001',
    userId: '00000000-0000-0000-0000-000000000002',
  };
  
  const adapter = await getFileImportAdapter();
  
  const result = await adapter.processFile({
    fileName: 'test-debug.csv',
    fileBuffer,
    mimeType: 'text/csv',
    options,
  });
  
  console.log('\nResult:');
  console.log(`Total rows: ${result.totalRows}`);
  console.log(`Calculated: ${result.calculatedRows}`);
  console.log(`Review: ${result.reviewRequiredRows}`);
  console.log(`Rejected: ${result.rejectedRows}`);
  console.log(`Failed: ${result.failedRows}`);
  console.log(`Warnings: ${result.warningRows}`);
  
  console.log('\nRow results (first 5):');
  for (const row of result.rowResults.slice(0, 5)) {
    console.log(`  Row ${row.rowNumber}: status=${row.status}, errors=${row.errors?.length || 0}, warnings=${row.warnings?.length || 0}`);
    if (row.errors && row.errors.length > 0) {
      console.log(`  Errors:`, row.errors);
    }
  }
  
  // Check parsed rows
  console.log('\nParsed rows (first 3):');
  // The result doesn't include parsed rows directly, but we can check rowResults
  for (const row of result.rowResults.slice(0, 3)) {
    console.log(`Row ${row.rowNumber}: status=${row.status}`);
    if (row.errors) console.log('  Errors:', JSON.stringify(row.errors, null, 2));
    if (row.warnings) console.log('  Warnings:', JSON.stringify(row.warnings, null, 2));
  }
}

main().catch(console.error).finally(() => process.exit(0));