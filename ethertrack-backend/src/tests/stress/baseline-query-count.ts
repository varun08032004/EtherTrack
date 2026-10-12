import 'dotenv/config';
import { getFileImportAdapter } from '../../services/ingestion/file/fileImportAdapter';
import { FileImportOptions } from '../../services/ingestion/file/types';
import { generateStressDataset, createBenchmarkConfig, generateCsvContent } from './data-generator';
import { pool, safeQuery as originalSafeQuery } from '../../db/pool.js';

interface QueryCounter {
  total: number;
  byType: Map<string, number>;
  details: Array<{type: string; query: string}>;
}

const queryCounter: QueryCounter = { total: 0, byType: new Map(), details: [] };

// Wrap the original safeQuery to count queries
async function countingSafeQuery(query: string, params?: any[]) {
  queryCounter.total++;
  const type = query.trim().split(' ')[0].toUpperCase();
  queryCounter.byType.set(type, (queryCounter.byType.get(type) || 0) + 1);
  queryCounter.details.push({ type, query: query.substring(0, 100) });
  return originalSafeQuery(query, params);
}

async function main() {
  console.log('=== BASELINE QUERY COUNT ===\n');
  
  const { generateStressDataset, createBenchmarkConfig } = await import('./data-generator');
  
  const config = createBenchmarkConfig(100);
  const records = generateStressDataset(config);
  console.log(`Generated ${records.length} stress records`);
  
  const options = {
    organizationId: '00000000-0000-0000-0000-000000000001',
    userId: 'c83408a5-926c-4c45-b9c8-48e1c35d3c20',
    idempotencyKey: `baseline-${Date.now()}`,
    reportingPeriodId: null,
    metadata: { source: 'benchmark' },
  };
  
  const csvContent = generateCsvContent(records);
  const fileBuffer = Buffer.from(csvContent, 'utf8');
  
  const adapter = await getFileImportAdapter();
  
  const context = {
    fileName: 'baseline-test.csv',
    fileBuffer,
    mimeType: 'text/csv',
    options,
  };
  
  // Monkey-patch the pool's query method to count
  const originalQuery = pool.query.bind(pool);
  pool.query = async (query: string, params?: any[]) => {
    return countingSafeQuery(query, params);
  };
  
  const startTime = Date.now();
  const result = await adapter.processFile(context);
  const duration = Date.now() - startTime;
  
  // Restore
  pool.query = originalQuery;
  
  console.log('\n=== RESULTS ===');
  console.log(`Duration: ${duration} ms`);
  console.log(`Rows: ${result.totalRows}`);
  console.log(`Calculated: ${result.calculatedRows}`);
  console.log(`Review: ${result.reviewRequiredRows}`);
  console.log(`Rejected: ${result.rejectedRows}`);
  console.log(`Failed: ${result.failedRows}`);
  console.log(`Rows/sec: ${(result.totalRows / (duration / 1000)).toFixed(2)}`);
  
  console.log('\n=== QUERY COUNTS ===');
  console.log(`Total queries: ${queryCounter.total}`);
  console.log('By type:');
  for (const [type, count] of queryCounter.byType.entries()) {
    console.log(`  ${type}: ${count}`);
  }
  
  console.log('\nKey categories:');
  const queries = queryCounter.byType;
  console.log(`  SELECT: ${queries.get('SELECT') || 0}`);
  console.log(`  INSERT: ${queries.get('INSERT') || 0}`);
  console.log(`  UPDATE: ${queries.get('UPDATE') || 0}`);
  console.log(`  BEGIN: ${queries.get('BEGIN') || 0}`);
  console.log(`  COMMIT: ${queries.get('COMMIT') || 0}`);
  
  console.log(`\nPer-row queries: ${(queryCounter.total / result.totalRows).toFixed(1)}`);
  
  // Show top queries
  console.log('\nSample queries:');
  const typeCounts = new Map<string, number>();
  for (const d of queryCounter.details) {
    const key = d.type + ': ' + d.query;
    typeCounts.set(key, (typeCounts.get(key) || 0) + 1);
  }
  const sorted = Array.from(typeCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 20);
  for (const [key, count] of sorted) {
    console.log(`  ${count}x: ${key}`);
  }
  
  await pool.end();
  process.exit(0);
}

main().catch(async (e) => {
  console.error('Test failed:', e);
  await pool.end();
  process.exit(1);
});