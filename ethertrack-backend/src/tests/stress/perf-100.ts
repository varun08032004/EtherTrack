import 'dotenv/config';
import { FileImportAdapter } from '../../../src/services/ingestion/file/fileImportAdapter.js';
import { generateStressDataset, createBenchmarkConfig, generateCsvContent } from '../stress/data-generator.js';
import { createHash } from 'crypto';
import { pool } from '../../../db/pool.js';

async function main() {
  const adapter = new FileImportAdapter();
  await adapter.initialize();
  
  const config = createBenchmarkConfig(100);
  config.organizationId = '00000000-0000-0000-0000-000000000001';
  config.userId = '00000000-0000-0000-0000-000000000002';
  
  const dataset = generateStressDataset(config);
  const csvContent = generateCsvContent(dataset);
  const fileBuffer = Buffer.from(csvContent, 'utf8');
  const fileHash = createHash('sha256').update(fileBuffer).digest('hex');
  
  const options = {
    organizationId: config.organizationId,
    userId: config.userId,
    idempotencyKey: `perf-test-${fileHash}-${Date.now()}`,
    metadata: { fileName: 'perf-100.csv' }
  };
  
  const startTime = Date.now();
  const result = await adapter.processFile({
    fileName: 'perf-100.csv',
    fileBuffer,
    mimeType: 'text/csv',
    options
  });
  const duration = Date.now() - startTime;
  
  console.log(`\n=== 100 ROW PERFORMANCE TEST ===`);
  console.log(`Duration: ${duration}ms`);
  console.log(`Throughput: ${Math.round(100 / (duration / 1000))} rows/sec`);
  console.log(`Total: ${result.totalRows}`);
  console.log(`Calculated: ${result.calculatedRows}`);
  console.log(`Review: ${result.reviewRequiredRows}`);
  console.log(`Rejected: ${result.rejectedRows}`);
  console.log(`Failed: ${result.failedRows}`);
  
  await pool.end();
}

main().catch(console.error);