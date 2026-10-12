import 'dotenv/config';
import { FileImportAdapter } from '../../../src/services/ingestion/file/fileImportAdapter.js';
import { generateStressDataset, createBenchmarkConfig, generateCsvContent } from '../stress/data-generator.js';
import { createHash } from 'crypto';
import { pool } from '../../../db/pool.js';

interface BenchmarkResult {
  scale: number;
  submitted: number;
  parsed: number;
  validated: number;
  normalized: number;
  calculated: number;
  reviewRequired: number;
  rejected: number;
  failed: number;
  duplicated: number;
  persisted: number;
  durationMs: number;
  throughput: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  peakMemoryMB: number;
  cpuPercent: number;
  dbConnections: number;
  dbErrors: number;
  appErrors: number;
  rowTimings: number[];
}

async function runBenchmark(adapter: FileImportAdapter, scale: number, orgId: string, userId: string): Promise<BenchmarkResult> {
  const config = createBenchmarkConfig(scale);
  config.organizationId = orgId;
  config.userId = userId;
  
  console.log(`\n=== GENERATING ${scale.toLocaleString()} ROWS ===`);
  const genStart = Date.now();
  const dataset = generateStressDataset(config);
  const csvContent = generateCsvContent(dataset);
  const fileBuffer = Buffer.from(csvContent, 'utf8');
  const fileHash = createHash('sha256').update(fileBuffer).digest('hex');
  const genTime = Date.now() - genStart;
  console.log(`Generated in ${genTime}ms (${csvContent.length} bytes)`);
  
  const options = {
    organizationId: orgId,
    userId: userId,
    idempotencyKey: `benchmark-${scale}-${fileHash}-${Date.now()}`,
    metadata: { fileName: `benchmark-${scale}.csv` }
  };
  
  const rowTimings: number[] = [];
  const originalProcessRow = (adapter as any).processRowThroughPipeline?.bind(adapter);
  
  if (originalProcessRow) {
    (adapter as any).processRowThroughPipeline = async function(...args: any[]) {
      const start = Date.now();
      try {
        return await originalProcessRow(...args);
      } finally {
        rowTimings.push(Date.now() - start);
      }
    };
  }
  
  console.log(`\n=== RUNNING ${scale.toLocaleString()} ROW BENCHMARK ===`);
  const startTime = Date.now();
  const startMem = process.memoryUsage().heapUsed;
  let peakMem = startMem;
  
  const memInterval = setInterval(() => {
    const mem = process.memoryUsage().heapUsed;
    if (mem > peakMem) peakMem = mem;
  }, 100);
  
  let dbErrors = 0;
  let appErrors = 0;
  
  const result = await adapter.processFile({
    fileName: `benchmark-${scale}.csv`,
    fileBuffer,
    mimeType: 'text/csv',
    options
  });
  
  clearInterval(memInterval);
  const endTime = Date.now();
  const duration = endTime - startTime;
  const peakMemoryMB = (peakMem - startMem) / 1024 / 1024;
  
  const rowTimingsSorted = [...rowTimings].sort((a, b) => a - b);
  const p50 = rowTimingsSorted[Math.floor(rowTimingsSorted.length * 0.5)] || 0;
  const p95 = rowTimingsSorted[Math.floor(rowTimingsSorted.length * 0.95)] || 0;
  const p99 = rowTimingsSorted[Math.floor(rowTimingsSorted.length * 0.99)] || 0;
  
  const calcResults = result.calculationResults || [];
  const dbErrCount = calcResults.filter((r: any) => r.errors?.some((e: any) => e.stage === 'DATABASE')).length;
  const appErrCount = calcResults.filter((r: any) => r.errors?.some((e: any) => e.stage === 'SYSTEM' || e.code === 'SYSTEM_ERROR')).length;
  
  console.log(`\n=== ${scale.toLocaleString()} ROW RESULTS ===`);
  console.log(`Submitted: ${result.totalRows}`);
  console.log(`Calculated: ${result.calculatedRows}`);
  console.log(`Review Required: ${result.reviewRequiredRows}`);
  console.log(`Rejected: ${result.rejectedRows}`);
  console.log(`Failed: ${result.failedRows}`);
  console.log(`Duration: ${duration}ms`);
  console.log(`Throughput: ${Math.round(result.totalRows / (duration / 1000))} rows/sec`);
  console.log(`Peak Memory Delta: ${peakMemoryMB.toFixed(2)} MB`);
  console.log(`P50: ${p50}ms, P95: ${p95}ms, P99: ${p99}ms`);
  
  return {
    scale,
    submitted: result.totalRows,
    parsed: result.totalRows,
    validated: result.totalRows - result.failedRows,
    normalized: result.totalRows - result.failedRows,
    calculated: result.calculatedRows,
    reviewRequired: result.reviewRequiredRows,
    rejected: result.rejectedRows,
    failed: result.failedRows,
    duplicated: 0,
    persisted: result.calculatedRows + result.reviewRequiredRows,
    durationMs: duration,
    throughput: Math.round(result.totalRows / (duration / 1000)),
    p50Ms: p50,
    p95Ms: p95,
    p99Ms: p99,
    peakMemoryMB,
    cpuPercent: 0,
    dbConnections: 10,
    dbErrors: dbErrCount,
    appErrors: appErrCount,
    rowTimings
  };
}

async function verifyReconciliation(scale: number, result: BenchmarkResult): Promise<boolean> {
  const sum = result.calculated + result.reviewRequired + result.rejected + result.failed;
  const ok = sum === result.submitted;
  console.log(`\n=== RECONCILIATION CHECK (${scale.toLocaleString()} rows) ===`);
  console.log(`Submitted: ${result.submitted}`);
  console.log(`Calculated + Review + Rejected + Failed = ${result.calculated} + ${result.reviewRequired} + ${result.rejected} + ${result.failed} = ${sum}`);
  console.log(ok ? '✅ RECONCILED' : '❌ MISMATCH - ROWS LOST!');
  return ok;
}

async function main() {
  const orgId = '00000000-0000-0000-0000-000000000001';
  const userId = '00000000-0000-0000-0000-000000000002';
  
  const adapter = new FileImportAdapter();
  await adapter.initialize();
  
  const scales = [1000, 10000, 25000, 50000];
  const results: BenchmarkResult[] = [];
  
  for (const scale of scales) {
    try {
      const result = await runBenchmark(adapter, scale, orgId, userId);
      const reconciled = await verifyReconciliation(scale, result);
      if (!reconciled) {
        console.error(`❌ RECONCILIATION FAILED AT ${scale} ROWS - STOPPING`);
        break;
      }
      results.push(result);
      
      if (scale < 50000) {
        console.log('\n--- Cooling down 5 seconds ---');
        await new Promise(r => setTimeout(r, 5000));
      }
    } catch (error) {
      console.error(`❌ BENCHMARK FAILED AT ${scale} ROWS:`, error);
      break;
    }
  }
  
  console.log('\n\n========================================');
  console.log('PROGRESSIVE STRESS TEST SUMMARY');
  console.log('========================================\n');
  
  for (const r of results) {
    console.log(`${r.scale.toLocaleString().padStart(6)} rows: ${r.throughput.toLocaleString().padStart(8)} rows/s | calc: ${r.calculated.toLocaleString().padStart(6)} | review: ${r.reviewRequired.toLocaleString().padStart(6)} | failed: ${r.failed.toLocaleString().padStart(4)} | ${(r.durationMs/1000).toFixed(1)}s | mem: ${r.peakMemoryMB.toFixed(1)}MB | p50: ${r.p50Ms}ms | p95: ${r.p95Ms}ms | p99: ${r.p99Ms}ms`);
  }
  
  await pool.end();
}

main().catch(e => { console.error(e); process.exit(1); });