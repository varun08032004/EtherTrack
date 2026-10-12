import 'dotenv/config';
import { getFileImportAdapter } from '../../services/ingestion/file/fileImportAdapter';
import { FileImportOptions, FileImportContext } from '../../services/ingestion/file/types';
import { generateStressDataset, generateCsvContent, StressRecord } from './data-generator';
import { pool } from '../../db/pool.js';

interface BenchmarkMetrics {
  datasetSize: number;
  fileSizeBytes: number;
  mimeType: string;
  totalDurationMs: number;
  parseDurationMs: number;
  processDurationMs: number;
  persistDurationMs: number;
  rowsPerSecond: number;
  totalRows: number;
  calculatedRows: number;
  reviewRequiredRows: number;
  rejectedRows: number;
  failedRows: number;
  warningRows: number;
  insertLatencyMs: number;
  queryLatencyMs: number;
  peakMemoryMb: number;
  errors: string[];
}

async function measureMemory(): Promise<number> {
  if (global.gc) {
    global.gc();
  }
  const usage = process.memoryUsage();
  return Math.round(usage.heapUsed / 1024 / 1024);
}

async function runBenchmark(records: any[], options: FileImportOptions, mimeType: string): Promise<BenchmarkMetrics> {
  const metrics: BenchmarkMetrics = {
    datasetSize: records.length,
    fileSizeBytes: 0,
    mimeType,
    totalDurationMs: 0,
    parseDurationMs: 0,
    processDurationMs: 0,
    persistDurationMs: 0,
    rowsPerSecond: 0,
    totalRows: 0,
    calculatedRows: 0,
    reviewRequiredRows: 0,
    rejectedRows: 0,
    failedRows: 0,
    warningRows: 0,
    insertLatencyMs: 0,
    queryLatencyMs: 0,
    peakMemoryMb: 0,
    errors: [],
  };
  
  const startTime = Date.now();
  let peakMemory = 0;
  
  try {
    // Generate file content
    const { generateCsvContent } = await import('./data-generator');
    const csvContent = generateCsvContent(records);
    const fileBuffer = Buffer.from(csvContent, 'utf8');
    metrics.fileSizeBytes = fileBuffer.length;
    
    console.log(`  Generated ${mimeType} file: ${metrics.fileSizeBytes} bytes, ${records.length} rows`);
    
    // Get adapter
    const adapter = await getFileImportAdapter();
    
    // Measure parse time
    const parseStart = Date.now();
    const context = {
      fileName: `benchmark-${records.length}.csv`,
      fileBuffer,
      mimeType,
      options,
    };
    
    const parseEnd = Date.now();
    metrics.parseDurationMs = parseEnd - parseStart;
    
    // Process
    const processStart = Date.now();
    const result = await adapter.processFile(context);
    const processEnd = Date.now();
    metrics.processDurationMs = processEnd - processStart;
    
    // Memory
    const mem = await measureMemory();
    peakMemory = Math.max(peakMemory, mem);
    metrics.peakMemoryMb = peakMemory;
    
    // Update metrics
    metrics.totalDurationMs = Date.now() - startTime;
    metrics.totalRows = result.totalRows;
    metrics.calculatedRows = result.calculatedRows;
    metrics.reviewRequiredRows = result.reviewRequiredRows;
    metrics.rejectedRows = result.rejectedRows;
    metrics.failedRows = result.failedRows;
    metrics.warningRows = result.warningRows;
    metrics.rowsPerSecond = metrics.totalRows / (metrics.totalDurationMs / 1000);
    
  } catch (error) {
    metrics.errors.push(error instanceof Error ? error.message : String(error));
  }
  
  return metrics;
}

async function main() {
  console.log('=== SMALL BENCHMARK TEST ===');
  console.log('Testing 100 rows...\n');
  
  const { generateStressDataset, createBenchmarkConfig } = await import('./data-generator');
  const { CachedFactorResolutionService } = await import('../../services/cachedFactorResolutionService');
  
  // Generate small dataset
  const config = createBenchmarkConfig(100);
  const records = generateStressDataset(config);
  console.log(`Generated ${records.length} stress records`);
  
  // Clear cache before test
  CachedFactorResolutionService.clearCache();
  
  const options: any = {
    organizationId: '00000000-0000-0000-0000-000000000001',
    userId: 'c83408a5-926c-4c45-b9c8-48e1c35d3c20',
    idempotencyKey: `bench-${Date.now()}`,
    reportingPeriodId: null,
    metadata: { source: 'benchmark' },
  };
  
  // Test CSV
  const csvMetrics = await runBenchmark(records, options, 'text/csv');
  
  console.log('\n=== RESULTS ===');
  console.log(`Dataset: ${csvMetrics.datasetSize} rows`);
  console.log(`File size: ${csvMetrics.fileSizeBytes} bytes`);
  console.log(`Total duration: ${csvMetrics.totalDurationMs} ms`);
  console.log(`Parse duration: ${csvMetrics.parseDurationMs} ms`);
  console.log(`Process duration: ${csvMetrics.processDurationMs} ms`);
  console.log(`Total rows: ${csvMetrics.totalRows}`);
  console.log(`Calculated: ${csvMetrics.calculatedRows}`);
  console.log(`Review required: ${csvMetrics.reviewRequiredRows}`);
  console.log(`Rejected: ${csvMetrics.rejectedRows}`);
  console.log(`Failed: ${csvMetrics.failedRows}`);
  console.log(`Warnings: ${csvMetrics.warningRows}`);
  console.log(`Rows/second: ${csvMetrics.rowsPerSecond.toFixed(2)}`);
  console.log(`Peak memory: ${csvMetrics.peakMemoryMb} MB`);
  
  if (csvMetrics.errors.length > 0) {
    console.log('\nErrors:');
    csvMetrics.errors.forEach(e => console.log(`  - ${e}`));
  }
  
  // Cache stats
  const cacheStats = CachedFactorResolutionService.getStats();
  console.log('\n=== CACHE STATS ===');
  console.log(`Hits: ${cacheStats.hits}`);
  console.log(`Misses: ${cacheStats.misses}`);
  console.log(`Size: ${cacheStats.size}`);
  console.log(`Hit rate: ${(cacheStats.hitRate * 100).toFixed(1)}%`);
  
  await pool.end();
  process.exit(0);
}

main().catch(async (e) => {
  console.error('Benchmark failed:', e);
  await pool.end();
  process.exit(1);
});