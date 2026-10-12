import 'dotenv/config';
import { FileImportAdapter } from '../../../src/services/ingestion/file/fileImportAdapter.js';
import { generateStressDataset, createBenchmarkConfig, generateCsvContent } from '../stress/data-generator.js';
import { v4 as uuidv4 } from 'uuid';
import { createHash } from 'crypto';

async function main() {
  console.log('=== Running Stress Benchmark (1K rows) ===\n');
  
  const adapter = new FileImportAdapter();
  await adapter.initialize();
  
  const config = createBenchmarkConfig(1000);
  const dataset = generateStressDataset(config);
  const csvContent = generateCsvContent(dataset);
  const fileBuffer = Buffer.from(csvContent, 'utf8');
  const fileHash = createHash('sha256').update(fileBuffer).digest('hex');
  
  const options = {
    organizationId: config.organizationId,
    userId: config.userId,
    idempotencyKey: `benchmark-${fileHash}-${Date.now()}`,
    metadata: { fileName: 'benchmark-1k.csv' }
  };
  
  const startTime = Date.now();
  const result = await adapter.processFile({
    fileName: 'benchmark-1k.csv',
    fileBuffer,
    mimeType: 'text/csv',
    options
  });
  const endTime = Date.now();
  
  console.log('\n=== Benchmark Results (1K rows) ===');
  console.log(`Total time: ${endTime - startTime}ms`);
  console.log(`Total rows: ${result.totalRows}`);
  console.log(`Calculated: ${result.calculatedRows}`);
  console.log(`Review required: ${result.reviewRequiredRows}`);
  console.log(`Rejected: ${result.rejectedRows}`);
  console.log(`Failed: ${result.failedRows}`);
  console.log(`Warnings: ${result.warningRows}`);
  console.log(`Throughput: ${Math.round(result.totalRows / ((endTime - startTime) / 1000))} rows/sec`);
  
  if (result.failedRows > 0) {
    console.log('\nFailed rows:');
    result.calculationResults.filter(r => r.status === 'FAILED').slice(0, 5).forEach(r => {
      console.log(`  Row ${r.rowNumber}: ${r.errors.map(e => e.message).join(', ')}`);
    });
  }
}

main().catch(console.error);