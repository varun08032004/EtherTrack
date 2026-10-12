import 'dotenv/config';
import { FactorResolutionService } from '../../services/factorResolutionService.ts';
import { EXAMPLES_BY_SPLIT } from './gold-dataset-v2.ts';

interface FactorBenchmarkResult {
  activity: string;
  expectedFactorCode?: string;
  expectedFactorVersion?: string;
  retrievedFactor: {
    factorId: string;
    factorCode: string;
    factorVersionId: string;
    factorValue: number;
    unitNumerator: string;
    unitDenominator: string;
  } | null;
  topCandidates: any[];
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
  let top1Match = 0;
  let top3Match = 0;
  let top5Match = 0;
  
  for (const act of testActivities) {
    try {
      const result = await FactorResolutionService.resolveFactor({
        activityType: act.activity,
        geography: act.geography,
        unit: act.unit,
        calculationDate: act.date,
        scope: act.scope,
        methodologyVersion: 'GHG_PROTOCOL_CORPORATE',
      });
      
      if (!result || !result.success || !result.factor) {
        console.log(`❌ ${act.activity} (${act.geography}, ${act.unit}): UNRESOLVED - ${result?.error || 'No factor returned'}`);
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
      const factorCode = result.factor.factorCode;
      let top1Match = act.expectedFactorCode ? factorCode === act.expectedFactorCode : false;
      let top3Match = false;
      let top5Match = false;
      
      let wrongFactor = act.expectedFactorCode && factorCode !== act.expectedFactorCode;
      if (wrongFactor) wrongFactor++;
      if (top1Match) top1Match++;
      
      console.log(`${top1Match ? '✅' : '⚠️'} ${act.activity} (${act.geography}, ${act.unit})`);
      console.log(`  Resolved: ${result.factor.factorCode} v${result.factor.factorVersionId} = ${result.factor.factorValue} ${result.factor.unitNumerator}/${result.factor.unitDenominator}`);
      if (act.expectedFactorCode) {
        console.log(`  Expected: ${act.expectedFactorCode} ${act.expectedFactorVersion ? `v${act.expectedFactorVersion}` : ''}`);
        if (result.factor.factorCode !== act.expectedFactorCode) {
          console.log(`  ❌ WRONG FACTOR!`);
        } else {
          console.log(`  ✅ CORRECT`);
        }
      }
      
      results.push({
        activity: act.activity,
        expectedFactorCode: act.expectedFactorCode,
        expectedFactorVersion: act.expectedFactorVersion,
        retrievedFactor: result.factor ? {
          factorId: result.factor.factorId,
          factorCode: result.factor.factorCode,
          factorVersionId: result.factor.factorVersionId,
          factorValue: result.factor.factorValue,
          unitNumerator: result.factor.unitNumerator,
          unitDenominator: result.factor.unitDenominator,
        } : null,
        top1Match,
        top3Match,
        top5Match,
        unresolved: false,
        wrongFactor,
      });
      
    } catch (error) {
      console.log(`❌ ${act.activity} (${act.geography}, ${act.unit}): ERROR - ${error instanceof Error ? error.message : String(error)}`);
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
  console.log(`Top-1 Accuracy: ${top1Match}/${resolved} (${resolved > 0 ? (top1Match/resolved*100).toFixed(1) : 0}%)`);
  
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
    else byActivity[r.activity].correct++;
  }
  
  for (const [activity, stats] of Object.entries(byActivity)) {
    const acc = stats.total > 0 ? (stats.correct / stats.total * 100).toFixed(1) : 0;
    console.log(`  ${activity}: ${stats.correct}/${stats.total} correct, ${stats.unresolved} unresolved, ${stats.wrong} wrong (${acc}% accuracy)`);
  }
  
  // Save detailed report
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
      top1Accuracy: resolved > 0 ? top1Match / resolved : 0,
      wrongFactorRate: testActivities.length > 0 ? wrongFactor / testActivities.length : 0,
      unresolvedRate: testActivities.length > 0 ? unresolved / testActivities.length : 0,
    },
    perActivity: Object.fromEntries(Object.entries(byActivity).map(([k, v]) => [k, {...v, accuracy: v.total > 0 ? v.correct / v.total : 0}])),
    details: results,
  }, null, 2));
  console.log(`\nDetailed report saved to: ${reportPath}`);
  
  console.log('\n=== FACTOR RETRIEVAL BENCHMARK COMPLETE ===');
}

main().catch(err => {
  console.error('Benchmark failed:', err);
  process.exit(1);
});