import 'dotenv/config';
import { aiModelGateway } from '../../services/ai/modelGateway.mts';
import { CarbonAIBenchmarkRunner } from '../../services/ai/benchmark/runner/benchmark-runner';
import { EXAMPLES_BY_SPLIT } from '../../services/ai/benchmark/data/gold/gold-dataset-v3';

async function runGoldV3Benchmark() {
  console.log('=== Gold v3 Benchmark ===\n');
  
  await aiModelGateway.initialize();
  const health = aiModelGateway.getHealthStatus();
  const healthy = health.filter(h => h.status === 'healthy');
  if (healthy.length === 0) throw new Error('No healthy AI providers');
  console.log(`Provider: ${healthy[0].provider}/${healthy[0].model}\n`);

  // Run test split
  const testExamples = EXAMPLES_BY_SPLIT.test;
  console.log(`Testing ${testExamples.length} examples from test split\n`);

  // Use a valid organization ID (from the database)
  const config = {
    split: 'test' as const,
    model: 'nemotron-3-ultra',
    promptVersion: '1.0.0',
    useTwoPass: true,
    temperature: 0.1,
    maxTokens: 4096,
    organizationId: '00000000-0000-0000-0000-000000000001', // Valid UUID
    userId: '00000000-0000-0000-0000-000000000002',
  };

  const runner = new (await import('../../services/ai/benchmark/runner/benchmark-runner')).CarbonAIBenchmarkRunner(config);
  await runner.initialize();
  const result = await runner.run();
  
  console.log('\n=== BENCHMARK RESULTS ===');
  console.log(`Document Classification Accuracy: ${(result.documentClassification.accuracy * 100).toFixed(1)}%`);
  console.log(`Activity Precision: ${(result.activityExtraction.activityPrecision * 100).toFixed(1)}%`);
  console.log(`Activity Recall: ${(result.activityExtraction.activityRecall * 100).toFixed(1)}%`);
  console.log(`Activity F1: ${(result.activityExtraction.activityF1 * 100).toFixed(1)}%`);
  
  // Save detailed report
  const fs = await import('fs');
  const path = await import('path');
  const reportsDir = path.join(process.cwd(), 'benchmark-reports');
  if (!fs.existsSync(reportsDir)) {
    fs.mkdirSync(reportsDir, { recursive: true });
  }
  const reportPath = path.join(reportsDir, `gold-v3-benchmark-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
  fs.writeFileSync(reportPath, JSON.stringify(result, null, 2));
  console.log(`\nReport saved to: ${reportPath}`);
}

runGoldV3Benchmark().catch(console.error);