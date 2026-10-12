import 'dotenv/config';
import { runBenchmark, generateReport } from '../../services/ai/benchmark/runner/benchmark-runner.ts';
import { EXAMPLES_BY_SPLIT } from '../../services/ai/benchmark/data/gold/gold-dataset-v2.ts';

async function main() {
  console.log('=== Carbon AI Benchmark v2.0 ===\n');
  
  // Print dataset statistics
  const total = Object.values(EXAMPLES_BY_SPLIT).flat().length;
  console.log(`Dataset: ${total} examples`);
  console.log(`  Train: ${EXAMPLES_BY_SPLIT.train.length}`);
  console.log(`  Validation: ${EXAMPLES_BY_SPLIT.validation.length}`);
  console.log(`  Test: ${EXAMPLES_BY_SPLIT.test.length}`);
  console.log(`  Holdout: ${EXAMPLES_BY_SPLIT.holdout.length}`);
  console.log('');

  const config = {
    split: 'test' as const,
    model: 'nvidia/nemotron-3-ultra-550b-a55b',
    promptVersion: 'carbon-extraction-v1',
    useTwoPass: false,
    temperature: 0.1,
    maxTokens: 4096,
    organizationId: '00000000-0000-0000-0000-000000000001',
    userId: '00000000-0000-0000-0000-000000000002',
  };

  console.log('Running benchmark...');
  const result = await runBenchmark(config);
  
  console.log('\n' + '='.repeat(60));
  console.log('BENCHMARK RESULTS');
  console.log('='.repeat(60));
  
  const report = generateReport(result);
  console.log(report);

  // Save detailed results
  const fs = await import('fs');
  const path = await import('path');
  const outDir = './src/services/ai/benchmark/reports';
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }
  
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const reportPath = path.join(outDir, `benchmark-${config.split}-${timestamp}.md`);
  const jsonPath = path.join(outDir, `benchmark-${config.split}-${timestamp}.json`);
  
  fs.writeFileSync(reportPath, report);
  fs.writeFileSync(jsonPath, JSON.stringify(result, null, 2));
  
  console.log(`\nReport saved to: ${reportPath}`);
  console.log(`JSON saved to: ${jsonPath}`);

  // Quality gate check
  console.log('\n' + '='.repeat(60));
  console.log('QUALITY GATE CHECK');
  console.log('='.repeat(60));
  
  const gates = [
    { name: 'Document Classification Accuracy >= 95%', value: result.documentClassification.accuracy, threshold: 0.95 },
    { name: 'Activity Precision >= 95%', value: result.activityExtraction.activityPrecision, threshold: 0.95 },
    { name: 'Activity Recall >= 95%', value: result.activityExtraction.activityRecall, threshold: 0.95 },
    { name: 'Activity F1 >= 95%', value: result.activityExtraction.activityF1, threshold: 0.95 },
    { name: 'Quantity Accuracy >= 98%', value: result.fieldAccuracy.quantity.exactMatch, threshold: 0.98 },
    { name: 'Unit Accuracy >= 98%', value: result.fieldAccuracy.unit.exactMatch, threshold: 0.98 },
    { name: 'Date Accuracy >= 95%', value: result.fieldAccuracy.date.exactMatch, threshold: 0.95 },
    { name: 'Scope Accuracy >= 95%', value: result.fieldAccuracy.scope.accuracy, threshold: 0.95 },
    { name: 'Auto-Accept Precision >= 99%', value: result.calibration.autoAcceptPrecision, threshold: 0.99 },
  ];

  let allPassed = true;
  for (const gate of gates) {
    const passed = gate.value >= gate.threshold;
    const status = passed ? '✅ PASS' : '❌ FAIL';
    console.log(`${status} ${gate.name}: ${(gate.value * 100).toFixed(1)}% (threshold: ${(gate.threshold * 100).toFixed(1)}%)`);
    if (!passed) allPassed = false;
  }

  console.log('\n' + (allPassed ? '✅ ALL QUALITY GATES PASSED' : '❌ SOME QUALITY GATES FAILED'));
  process.exit(allPassed ? 0 : 1);
}

main().catch(err => {
  console.error('Benchmark failed:', err);
  process.exit(1);
});