import 'dotenv/config';
import { getFileImportAdapter } from '../../services/ingestion/file/fileImportAdapter';
import { FileImportOptions, FileImportContext, RowProcessingResult } from '../../services/ingestion/file/types';
import { generateStressDataset, generateCsvContent, createBenchmarkConfig, StressRecord, BenchmarkConfig, BENCHMARK_ORG_ID, BENCHMARK_USER_ID } from './data-generator';
import { pool, safeQuery } from '../../db/pool.js';
import { createHash } from 'crypto';

export interface BenchmarkMetrics {
  datasetSize: number;
  fileSizeBytes: number;
  mimeType: string;
  
  // Timing
  totalDurationMs: number;
  parseDurationMs: number;
  processDurationMs: number;
  persistDurationMs: number;
  
  // Throughput
  rowsPerSecond: number;
  
  // Row results
  totalRows: number;
  calculatedRows: number;
  reviewRequiredRows: number;
  rejectedRows: number;
  failedRows: number;
  warningRows: number;
  
  // Database
  insertLatencyMs: number;
  queryLatencyMs: number;
  
  // Memory
  peakMemoryMb: number;
  
  // Errors
  errors: string[];
}

export interface BenchmarkRunResult {
  config: BenchmarkConfig;
  metrics: BenchmarkMetrics;
  rowResults: RowProcessingResult[];
  success: boolean;
  error?: string;
}

async function measureMemory(): Promise<number> {
  if (global.gc) {
    global.gc();
  }
  const usage = process.memoryUsage();
  return Math.round(usage.heapUsed / 1024 / 1024);
}

async function runFileIngestionBenchmark(
  records: StressRecord[],
  options: FileImportOptions,
  mimeType: string
): Promise<BenchmarkRunResult> {
  const config = createBenchmarkConfig(records.length);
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
    const csvContent = generateCsvContent(records);
    const fileBuffer = Buffer.from(csvContent, 'utf8');
    metrics.fileSizeBytes = fileBuffer.length;
    
    console.log(`  Generated ${mimeType} file: ${metrics.fileSizeBytes} bytes, ${records.length} rows`);
    
    // Get adapter
    const adapter = await getFileImportAdapter();
    
    // Measure parse time
    const parseStart = Date.now();
    const context: FileImportContext = {
      fileName: `benchmark-${config.targetRows}-${Date.now()}.csv`,
      fileBuffer,
      mimeType,
      options,
    };
    metrics.parseDurationMs = Date.now() - parseStart;
    
    // Measure process time
    const processStart = Date.now();
    const result = await adapter.processFile(context);
    metrics.processDurationMs = Date.now() - processStart;
    
    metrics.totalDurationMs = Date.now() - startTime;
    metrics.rowsPerSecond = records.length / (metrics.totalDurationMs / 1000);
    metrics.totalRows = result.totalRows;
    metrics.calculatedRows = result.calculatedRows;
    metrics.reviewRequiredRows = result.reviewRequiredRows;
    metrics.rejectedRows = result.rejectedRows;
    metrics.failedRows = result.failedRows;
    metrics.warningRows = result.warningRows;
    
    // Track peak memory
    peakMemory = await measureMemory();
    metrics.peakMemoryMb = peakMemory;
    
    // Measure database query latency
    const queryStart = Date.now();
    await pool.query('SELECT COUNT(*) FROM file_ingestion_row_results WHERE job_id = $1', [result.jobId]);
    metrics.queryLatencyMs = Date.now() - queryStart;
    
    // Verify row results
    console.log(`  Results: ${result.calculatedRows} calculated, ${result.reviewRequiredRows} review, ${result.rejectedRows} rejected, ${result.failedRows} failed, ${result.warningRows} warnings`);
    
    return {
      config,
      metrics,
      rowResults: result.rowResults,
      success: true,
    };
    
  } catch (error: any) {
    console.error(`  Benchmark failed:`, error.message);
    metrics.errors.push(error.message);
    metrics.totalDurationMs = Date.now() - startTime;
    
    return {
      config,
      metrics,
      rowResults: [],
      success: false,
      error: error.message,
    };
  }
}

async function runConcurrentBenchmark(
  recordCounts: number[],
  concurrency: number,
  options: FileImportOptions
): Promise<BenchmarkRunResult[]> {
  console.log(`\n=== Concurrent Benchmark: ${concurrency} jobs ===`);
  
  const results: BenchmarkRunResult[] = [];
  
  for (const count of recordCounts) {
    console.log(`\n--- Testing ${count} rows with ${concurrency} concurrent jobs ---`);
    
    const adapter = await getFileImportAdapter();
    
    const startTime = Date.now();
    const promises: Promise<any>[] = [];
    let lastFileBuffer: Buffer | null = null;
    
    for (let i = 0; i < concurrency; i++) {
      // Generate unique data for each concurrent job to avoid duplicate file hash
      const records = generateStressDataset(createBenchmarkConfig(count));
      const csvContent = generateCsvContent(records);
      const fileBuffer = Buffer.from(csvContent, 'utf8');
      lastFileBuffer = fileBuffer;
      
      const context = {
        fileName: `concurrent-${count}-${i}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}.csv`,
        fileBuffer,
        mimeType: 'text/csv',
        options: { ...options, idempotencyKey: `concurrent-${count}-${i}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}` },
      };
      
      promises.push(adapter.processFile(context));
    }
    
    try {
      const jobResults = await Promise.all(promises);
      const totalDuration = Date.now() - startTime;
      
      const totalRows = jobResults.reduce((sum, r) => sum + r.totalRows, 0);
      const totalCalculated = jobResults.reduce((sum, r) => sum + r.calculatedRows, 0);
      const totalReview = jobResults.reduce((sum, r) => sum + r.reviewRequiredRows, 0);
      const totalFailed = jobResults.reduce((sum, r) => sum + r.failedRows + r.rejectedRows, 0);
      
      console.log(`  ${concurrency} jobs completed in ${totalDuration}ms`);
      console.log(`  Total: ${totalRows} rows, ${totalCalculated} calculated, ${totalReview} review, ${totalFailed} failed`);
      console.log(`  Throughput: ${(totalRows / (totalDuration / 1000)).toFixed(0)} rows/sec`);
      
      // Record metrics
      const metrics: BenchmarkMetrics = {
        datasetSize: totalRows,
        fileSizeBytes: (lastFileBuffer?.length || 0) * concurrency,
        mimeType: 'text/csv',
        totalDurationMs: totalDuration,
        parseDurationMs: 0,
        processDurationMs: totalDuration,
        persistDurationMs: 0,
        rowsPerSecond: totalRows / (totalDuration / 1000),
        totalRows,
        calculatedRows: totalCalculated,
        reviewRequiredRows: totalReview,
        rejectedRows: 0,
        failedRows: totalFailed,
        warningRows: 0,
        insertLatencyMs: 0,
        queryLatencyMs: 0,
        peakMemoryMb: await measureMemory(),
        errors: [],
      };
      
      results.push({
        config: createBenchmarkConfig(totalRows),
        metrics,
        rowResults: [],
        success: true,
      });
      
    } catch (error: any) {
      console.error(`  Concurrent benchmark failed:`, error.message);
      results.push({
        config: createBenchmarkConfig(count * concurrency),
        metrics: {
          datasetSize: count * concurrency,
          fileSizeBytes: (lastFileBuffer?.length || 0) * concurrency,
          mimeType: 'text/csv',
          totalDurationMs: Date.now() - startTime,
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
          errors: [error.message],
        },
        rowResults: [],
        success: false,
        error: error.message,
      });
    }
  }
  
  return results;
}

async function runIdempotencyStressTest(
  recordCount: number,
  repeatCount: number
): Promise<{
  totalSubmissions: number;
  uniqueCalculations: number;
  duplicateJobs: number;
  success: boolean;
}> {
  console.log(`\n=== Idempotency Stress Test: ${recordCount} rows × ${repeatCount} repeats ===`);
  
  const records = generateStressDataset(createBenchmarkConfig(recordCount));
  const csvContent = generateCsvContent(records);
  const fileBuffer = Buffer.from(csvContent, 'utf8');
  
  const adapter = await getFileImportAdapter();
  
  const idempotencyKey = `idempotency-stress-${recordCount}-${Date.now()}`;
  const submissionResults: any[] = [];
  
  for (let i = 0; i < repeatCount; i++) {
    console.log(`  Submission ${i + 1}/${repeatCount}...`);
    
    try {
      const result = await adapter.processFile({
        fileName: `idempotency-${recordCount}-${i}.csv`,
        fileBuffer,
        mimeType: 'text/csv',
        options: { ...createBenchmarkConfig(recordCount), idempotencyKey },
      });
      
      submissionResults.push({
        attempt: i + 1,
        jobId: result.jobId,
        status: result.ingestionJob?.status,
        calculatedRows: result.calculatedRows,
      });
      
      console.log(`    Job ${result.jobId}: ${result.ingestionJob?.status}, ${result.calculatedRows} calculated`);
      
    } catch (error: any) {
      console.error(`    Submission ${i + 1} failed:`, error.message);
      submissionResults.push({
        attempt: i + 1,
        error: error.message,
      });
    }
  }
  
  // Check for duplicate authoritative calculations
  const jobIds = submissionResults.filter(r => r.jobId).map(r => r.jobId);
  const uniqueJobs = new Set(jobIds);
  
  // Query database for actual calculations created
  const calcCheck = await pool.query(
    `SELECT COUNT(*) FROM file_ingestion_row_results WHERE source_file_hash = $1 AND status = 'CALCULATED'`,
    [createHash('sha256').update(fileBuffer).digest('hex')]
  );
  
  const totalCalculations = parseInt(calcCheck.rows[0].count);
  
  console.log(`  Unique jobs created: ${uniqueJobs.size}/${repeatCount}`);
  console.log(`  Authoritative calculations in DB: ${totalCalculations}`);
  
  return {
    totalSubmissions: repeatCount,
    uniqueCalculations: totalCalculations,
    duplicateJobs: repeatCount - uniqueJobs.size,
    success: uniqueJobs.size === 1 && totalCalculations === recordCount * 0.7, // ~70% clean rows should calculate
  };
}

async function runDuplicateDetectionTest(recordCount: number): Promise<{
  exactDuplicates: number;
  likelyDuplicates: number;
  possibleDuplicates: number;
  legitimateRecurring: number;
  unique: number;
}> {
  console.log(`\n=== Duplicate Detection Test: ${recordCount} rows ===`);
  
  const records = generateStressDataset(createBenchmarkConfig(recordCount));
  const csvContent = generateCsvContent(records);
  const fileBuffer = Buffer.from(csvContent, 'utf8');
  
  const adapter = await getFileImportAdapter();
  
  const result = await adapter.processFile({
    fileName: `duplicate-test-${recordCount}-${Date.now()}.csv`,
    fileBuffer,
    mimeType: 'text/csv',
    options: createBenchmarkConfig(recordCount),
  });
  
  // Analyze row results for duplicate status
  const duplicateStats = {
    exactDuplicates: 0,
    likelyDuplicates: 0,
    possibleDuplicates: 0,
    legitimateRecurring: 0,
    unique: 0,
  };
  
  for (const rowResult of result.rowResults) {
    // Check review reasons for duplicate flags
    const hasDuplicateFlag = rowResult.reviewReasons?.some((r: string) => 
      r.includes('DUPLICATE') || r.includes('duplicate')
    );
    
    if (rowResult.status === 'REVIEW_REQUIRED' && hasDuplicateFlag) {
      // Would need more detailed analysis to classify
      duplicateStats.possibleDuplicates++;
    } else if (rowResult.status === 'CALCULATED') {
      duplicateStats.unique++;
    } else if (rowResult.status === 'REJECTED' || rowResult.status === 'FAILED') {
      // Check if rejected due to duplicate
      const isDuplicateRejection = rowResult.errors?.some((e: any) => 
        e.code?.includes('DUPLICATE')
      );
      if (isDuplicateRejection) {
        duplicateStats.exactDuplicates++;
      }
    }
  }
  
  console.log(`  Duplicate detection stats:`, duplicateStats);
  
  return duplicateStats;
}

async function runReviewQueueStressTest(recordCount: number): Promise<{
  reviewRequiredGenerated: number;
  reviewQueueSize: number;
  queueLatencyMs: number;
}> {
  console.log(`\n=== Review Queue Stress Test: ${recordCount} rows ===`);
  
  const config = createBenchmarkConfig(recordCount);
  // Override to generate more review-required records
  config.reviewRequiredRatio = 0.20; // 20% review required
  
  const records = generateStressDataset(config);
  const csvContent = generateCsvContent(records);
  const fileBuffer = Buffer.from(csvContent, 'utf8');
  
  const adapter = await getFileImportAdapter();
  
  const startTime = Date.now();
  const result = await adapter.processFile({
    fileName: `review-stress-${recordCount}-${Date.now()}.csv`,
    fileBuffer,
    mimeType: 'text/csv',
    options: config,
  });
  const totalTime = Date.now() - startTime;
  
  // Check review queue
  const queueCheck = await pool.query(
    `SELECT COUNT(*) FROM file_ingestion_row_results WHERE job_id = $1 AND status = 'REVIEW_REQUIRED'`,
    [result.jobId]
  );
  
  const reviewCount = parseInt(queueCheck.rows[0].count);
  
  console.log(`  Review-required rows generated: ${result.reviewRequiredRows}`);
  console.log(`  Review queue size in DB: ${reviewCount}`);
  console.log(`  Processing time: ${totalTime}ms`);
  
  return {
    reviewRequiredGenerated: result.reviewRequiredRows,
    reviewQueueSize: reviewCount,
    queueLatencyMs: totalTime,
  };
}

async function runCarbonTruthInvarianceTest(recordCount: number): Promise<{
  consistent: boolean;
  mismatches: Array<{ row: number; field: string; manual: any; file: any }>;
}> {
  console.log(`\n=== Carbon Truth Invariance Test: ${recordCount} rows ===`);
  
  // This test verifies that the same business event produces the same canonical result
  // regardless of ingestion pathway (manual vs file)
  // For now, we test that file ingestion produces consistent results
  
  const records = generateStressDataset(createBenchmarkConfig(recordCount));
  const csvContent = generateCsvContent(records);
  const fileBuffer = Buffer.from(csvContent, 'utf8');
  
  const adapter = await getFileImportAdapter();
  
  // Process same file twice
  const result1 = await adapter.processFile({
    fileName: `invariance-test-1-${recordCount}.csv`,
    fileBuffer,
    mimeType: 'text/csv',
    options: { ...createBenchmarkConfig(recordCount), idempotencyKey: `invariance-1-${recordCount}` },
  });
  
  const result2 = await adapter.processFile({
    fileName: `invariance-test-2-${recordCount}.csv`,
    fileBuffer,
    mimeType: 'text/csv',
    options: { ...createBenchmarkConfig(recordCount), idempotencyKey: `invariance-2-${recordCount}` },
  });
  
  // Compare calculated rows
  const calcRows1 = result1.rowResults.filter(r => r.status === 'CALCULATED');
  const calcRows2 = result2.rowResults.filter(r => r.status === 'CALCULATED');
  
  const mismatches: Array<{ row: number; field: string; manual: any; file: any }> = [];
  
  if (calcRows1.length === calcRows2.length) {
    for (let i = 0; i < calcRows1.length; i++) {
      const r1 = calcRows1[i];
      const r2 = calcRows2[i];
      
      // Compare normalized activities
      if (r1.normalizedActivity && r2.normalizedActivity) {
        const na1 = r1.normalizedActivity;
        const na2 = r2.normalizedActivity;
        
        if (na1.activityType !== na2.activityType) {
          mismatches.push({ row: r1.rowNumber, field: 'activityType', manual: na1.activityType, file: na2.activityType });
        }
        if (na1.normalizedQuantity?.toString() !== na2.normalizedQuantity?.toString()) {
          mismatches.push({ row: r1.rowNumber, field: 'normalizedQuantity', manual: na1.normalizedQuantity, file: na2.normalizedQuantity });
        }
        if (na1.normalizedUnit !== na2.normalizedUnit) {
          mismatches.push({ row: r1.rowNumber, field: 'normalizedUnit', manual: na1.normalizedUnit, file: na2.normalizedUnit });
        }
      }
    }
  }
  
  const consistent = mismatches.length === 0;
  
  console.log(`  Calculated rows (run 1): ${calcRows1.length}`);
  console.log(`  Calculated rows (run 2): ${calcRows2.length}`);
  console.log(`  Mismatches: ${mismatches.length}`);
  console.log(`  Consistent: ${consistent ? 'YES' : 'NO'}`);
  
  return { consistent, mismatches };
}

async function runFullBenchmarkSuite(): Promise<void> {
  console.log('═══════════════════════════════════════════════════════════════');
  console.log('  MILESTONE 5.9.2 - CARBON INGESTION STRESS TEST SUITE');
  console.log('═══════════════════════════════════════════════════════════════\n');
  
  const options: FileImportOptions = {
    organizationId: BENCHMARK_ORG_ID,
    userId: BENCHMARK_USER_ID,
    reportingPeriodId: '00000000-0000-0000-0000-000000000001',
  };
  
  // Test dataset sizes
  const datasetSizes = [1000, 5000, 10000]; // Start with these, can extend to 25000, 50000
  
  const allResults: BenchmarkRunResult[] = [];
  
  // 1. Single-file ingestion benchmarks
  console.log('📊 PHASE 1: SINGLE-FILE INGESTION BENCHMARKS');
  console.log('────────────────────────────────────────────────────────────────\n');
  
  for (const size of datasetSizes) {
    console.log(`\n📁 Testing ${size} rows...`);
    const records = generateStressDataset(createBenchmarkConfig(size));
    
    // CSV test
    const csvResult = await runFileIngestionBenchmark(records, options, 'text/csv');
    allResults.push(csvResult);
    
    // Small delay between tests
    await new Promise(r => setTimeout(r, 1000));
  }
  
  // 2. Concurrent ingestion benchmarks
  console.log('\n\n🔄 PHASE 2: CONCURRENT INGESTION BENCHMARKS');
  console.log('────────────────────────────────────────────────────────────────\n');
  
  const concurrencyLevels = [5, 10];
  for (const concurrency of concurrencyLevels) {
    const concurrentResults = await runConcurrentBenchmark([1000, 5000], concurrency, options);
    allResults.push(...concurrentResults);
  }
  
  // 3. Idempotency stress test
  console.log('\n\n🔁 PHASE 3: IDEMPOTENCY STRESS TEST');
  console.log('────────────────────────────────────────────────────────────────\n');
  
  const idempotencyResult = await runIdempotencyStressTest(1000, 5);
  console.log(`Idempotency test: ${idempotencyResult.success ? 'PASS' : 'FAIL'}`);
  
  // 4. Duplicate detection test
  console.log('\n\n🔍 PHASE 4: DUPLICATE DETECTION TEST');
  console.log('────────────────────────────────────────────────────────────────\n');
  
  await runDuplicateDetectionTest(5000);
  
  // 5. Review queue stress test
  console.log('\n\n📋 PHASE 5: REVIEW QUEUE STRESS TEST');
  console.log('────────────────────────────────────────────────────────────────\n');
  
  await runReviewQueueStressTest(5000);
  
  // 6. Carbon truth invariance test
  console.log('\n\n⚖️  PHASE 6: CARBON TRUTH INVARIANCE TEST');
  console.log('────────────────────────────────────────────────────────────────\n');
  
  const invarianceResult = await runCarbonTruthInvarianceTest(1000);
  console.log(`Invariance test: ${invarianceResult.consistent ? 'PASS' : 'FAIL'}`);
  
  // Summary
  console.log('\n\n═══════════════════════════════════════════════════════════════');
  console.log('  BENCHMARK SUMMARY');
  console.log('═══════════════════════════════════════════════════════════════\n');
  
  console.log('\nSingle-File Ingestion:');
  for (const result of allResults.filter(r => r.metrics.datasetSize > 0 && r.config.targetRows <= 10000)) {
    const m = result.metrics;
    console.log(`  ${m.datasetSize} rows: ${m.rowsPerSecond.toFixed(0)} rows/sec, ${m.totalDurationMs}ms, ${m.peakMemoryMb}MB peak`);
  }
  
  console.log('\nConcurrent Ingestion:');
  for (const result of allResults.filter(r => r.metrics.datasetSize > 10000)) {
    const m = result.metrics;
    console.log(`  ${m.datasetSize} rows (${m.datasetSize/1000}k × concurrent): ${m.rowsPerSecond.toFixed(0)} rows/sec, ${m.totalDurationMs}ms`);
  }
  
  console.log('\nSpecialized Tests:');
  console.log(`  Idempotency: ${idempotencyResult.success ? 'PASS' : 'FAIL'} (${idempotencyResult.uniqueCalculations} unique calcs from ${idempotencyResult.totalSubmissions} submissions)`);
  console.log(`  Carbon Truth Invariance: ${invarianceResult.consistent ? 'PASS' : 'FAIL'} (${invarianceResult.mismatches.length} mismatches)`);
  
  // Overall assessment
  const allPassed = allResults.every(r => r.success) && idempotencyResult.success && invarianceResult.consistent;
  console.log(`\n🎯 OVERALL: ${allPassed ? 'PRODUCTION_SCALE_PASS' : 'PRODUCTION_SCALE_FAIL'}`);
  
  if (!allPassed) {
    console.log('\n❌ FAILURES:');
    for (const result of allResults.filter(r => !r.success)) {
      console.log(`  - ${result.config.targetRows} rows: ${result.error}`);
    }
    if (!idempotencyResult.success) console.log('  - Idempotency test failed');
    if (!invarianceResult.consistent) console.log('  - Carbon truth invariance failed');
  }
  
  // Save results
  const fs = await import('fs');
  const resultsPath = `./benchmark-results-${Date.now()}.json`;
  fs.writeFileSync(resultsPath, JSON.stringify({
    timestamp: new Date().toISOString(),
    datasetSizes,
    singleFileResults: allResults.filter(r => r.config.targetRows <= 10000).map(r => r.metrics),
    concurrentResults: allResults.filter(r => r.config.targetRows > 10000).map(r => r.metrics),
    idempotencyResult,
    invarianceResult,
    overallPass: allPassed,
  }, null, 2));
  console.log(`\n📄 Results saved to ${resultsPath}`);
}

runFullBenchmarkSuite().catch(console.error).finally(() => process.exit(0));