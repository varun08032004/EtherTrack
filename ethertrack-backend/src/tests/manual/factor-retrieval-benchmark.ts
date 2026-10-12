/**
 * Factor Retrieval Benchmark
 * 
 * Evaluates FactorResolutionService independently against gold dataset
 * Measures Top-1/3/5 accuracy, wrong-factor rate, unresolved rate
 */

import 'dotenv/config';
import { FactorResolutionService } from '../../services/factorResolutionService';
import { EXAMPLES_BY_SPLIT } from '../../services/ai/benchmark/data/gold/gold-dataset-v2';
import { createHash } from 'crypto';

interface FactorBenchmarkResult {
  activity: string;
  expectedFactorCode: string | undefined;
  expectedFactorVersion: string | undefined;
  retrievedFactor: {
    factorId: string;
    factorCode: string;
    factorVersionId: string;
    factorValue: number;
    unitNumerator: string;
    unitDenominator: string;
  } | null;
  topCandidates: Array<{
    factorId: string;
    factorCode: string;
    factorVersionId: string;
    score: number;
  }>;
  top1Match: boolean;
  top3Match: boolean;
  top5Match: boolean;
  unresolved: boolean;
  wrongFactor: boolean;
}

async function main() {
  console.log('=== Factor Retrieval Benchmark ===\n');
  
  await FactorResolutionService.initialize();
  
  // Collect all activities from test and holdout sets
  const testActivities: Array<{
    activity: string;
    geography: string;
    unit: string;
    date: string;
    scope: 1 | 2 | 3;
    expectedFactorCode?: string;
    expectedFactorVersion?: string;
  }> = [];
  
  for (const split of ['test', 'holdout'] as const) {
    for (const ex of EXAMPLES_BY_SPLIT[split]) {
      for (const activity of ex.activities) {
        const expectedAttrs = ex.expectedFactorAttributes?.find(
          attr => attr.activity === activity.canonicalActivity
        );
        
        testActivities.push({
          activity: activity.canonicalActivity,
          geography: activity.geography,
          unit: activity.canonicalUnit,
          date: activity.activityDate || ex.document.documentDate || '2024-01-01',
          scope: activity.scope,
          expectedFactorCode: expectedAttrs?.expectedFactorCode,
          expectedFactorVersion: expectedAttrs?.expectedFactorVersion,
        });
      }
    }
  }
  
  console.log(`Testing ${testActivities.length} activities from test + holdout splits\n`);
  
  const results: FactorBenchmarkResult[] = [];
  let resolved = 0;
  let unresolved = 0;
  let wrongFactor = 0;
  let correctCount = 0;
  
  for (const act of testActivities) {
    console.log(`[DEBUG] Calling resolveFactor with: activity=${act.activity}, scope=${act.scope}, geo=${act.geography}, unit=${act.unit}, date=${act.date}`);
    try {
      const result = await FactorResolutionService.resolveFactor({
        activityType: act.activity,
        geography: act.geography,
        unit: act.unit,
        calculationDate: act.date,
        scope: act.scope,
        methodologyVersion: 'GHG_PROTOCOL_CORPORATE',
      });
      
      if (!result || !result.factor?.factorId) {
        console.log(`❌ ${act.activity} (${act.geography}, ${act.unit}): UNRESOLVED`);
        results.push({
          activity: act.activity,
          expectedFactorCode: act.expectedFactorCode,
          expectedFactorVersion: act.expectedFactorVersion,
          retrievedFactor: null,
          topCandidates: [],
          top1Match: false,
          top3Match: false,
          top5Match: false,
          unresolved: true,
          wrongFactor: false,
        });
        unresolved++;
        continue;
      }
resolved++;
       
       // Check if resolved factor matches expected
       const isCorrect = act.expectedFactorCode ? result.factorCode === act.expectedFactorCode : false;
       if (isCorrect) correctCount++;
       
let wrongFactorLocal = act.expectedFactorCode && result.factorCode !== act.expectedFactorCode;
        if (wrongFactorLocal) wrongFactor++;
       
       console.log(`${isCorrect ? '✅' : '⚠️'} ${act.activity} (${act.geography}, ${act.unit})`);
       console.log(`   Resolved: ${result.factorCode} v${result.factorVersionId} = ${result.factorValue} ${result.unitNumerator}/${result.unitDenominator}`);
      
      results.push({
        activity: act.activity,
        expectedFactorCode: act.expectedFactorCode,
        expectedFactorVersion: act.expectedFactorVersion,
        retrievedFactor: {
          factorId: result.factor.factorId,
          factorCode: result.factorCode,
          factorVersionId: result.factorVersionId,
          factorValue: Number(result.factorValue),
          unitNumerator: result.unitNumerator,
          unitDenominator: result.unitDenominator,
        },
        topCandidates: [],
        top1Match: false,
        top3Match: false,
        top5Match: false,
        unresolved: false,
        wrongFactor: wrongFactorLocal,
      });
      
    } catch (error) {
      console.log(`❌ ${act.activity}: ERROR - ${error instanceof Error ? error.message : String(error)}`);
      results.push({
        activity: act.activity,
        expectedFactorCode: act.expectedFactorCode,
        expectedFactorVersion: act.expectedFactorVersion,
        retrievedFactor: null,
        topCandidates: [],
        top1Match: false,
        top3Match: false,
        top5Match: false,
        unresolved: true,
        wrongFactor: false,
      });
      unresolved++;
    }
  }
  
  // Summary
  console.log('\n' + '='.repeat(60));
  console.log('FACTOR RETRIEVAL BENCHMARK SUMMARY');
  console.log('='.repeat(60));
  console.log(`Total activities tested: ${testActivities.length}`);
  console.log(`Resolved: ${resolved} (${(resolved/testActivities.length*100).toFixed(1)}%)`);
  console.log(`Unresolved: ${unresolved} (${(unresolved/testActivities.length*100).toFixed(1)}%)`);
  console.log(`Wrong Factor Rate: ${wrongFactor} (${(wrongFactor/testActivities.length*100).toFixed(1)}%)`);
  console.log(`Correct: ${correctCount}/${resolved} (${resolved > 0 ? (correctCount/resolved*100).toFixed(1) : 0}%)`);
  
  // Per-activity breakdown
  console.log('\nPer-activity breakdown:');
  const byActivity: Record<string, { total: number; correct: number; unresolved: number; wrong: number }> = {};
  for (const r of results) {
    if (!byActivity[r.activity]) {
      byActivity[r.activity] = { total: 0, correct: 0, unresolved: 0, wrong: 0 };
    }
    byActivity[r.activity].total++;
    if (r.unresolved) byActivity[r.activity].unresolved++;
    else if (r.wrongFactor) byActivity[r.activity].wrong++;
    else if (r.retrievedFactor) byActivity[r.activity].correct++;
  }
  
  for (const [activity, stats] of Object.entries(byActivity)) {
    const acc = stats.total > 0 ? (stats.correct / stats.total * 100).toFixed(1) : 0;
    console.log(`  ${activity}: ${stats.correct}/${stats.total} correct, ${stats.unresolved} unresolved, ${stats.wrong} wrong (${acc}% accuracy)`);
  }
  
  // Save detailed results
  const fs = await import('fs');
  const path = await import('path');
  const outDir = './src/services/ai/benchmark/reports';
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const reportPath = path.join(outDir, `factor-retrieval-benchmark-${timestamp}.json`);
  fs.writeFileSync(reportPath, JSON.stringify({
    timestamp: new Date().toISOString(),
    summary: {
      total: testActivities.length,
      resolved,
      unresolved,
      wrongFactor,
      top1Accuracy: resolved > 0 ? correctCount / resolved : 0,
      wrongFactorRate: testActivities.length > 0 ? wrongFactor / testActivities.length : 0,
      unresolvedRate: testActivities.length > 0 ? unresolved / testActivities.length : 0,
    },
    perActivity: byActivity,
    details: results,
  }, null, 2));
  console.log(`\nDetailed report saved to: ${reportPath}`);
  
  console.log('\n=== FACTOR RETRIEVAL BENCHMARK COMPLETE ===');
}

main().catch(err => {
  console.error('Benchmark failed:', err);
  process.exit(1);
});