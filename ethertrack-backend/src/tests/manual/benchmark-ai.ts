import { aiModelGateway } from '../services/ai/modelGateway';
import { mlInferenceEngine } from '../services/ml/mlInference';
import { hybridIngestionRouter } from '../services/ingestion/hybridRouter';
import { IngestionEngine } from '../services/ingestion/ingestionEngine';
import { ActivityNormalizationEngine } from '../services/activityNormalizationService';
import { CalculationEngine } from '../services/calculationEngine';
import { safeQuery as query } from '../../db/pool';

interface BenchmarkResult {
  route: string;
  totalDocs: number;
  successful: number;
  failed: number;
  avgLatencyMs: number;
  avgTokens: number;
  totalCostUsd: number;
  accuracy?: number;
}

async function runBenchmark() {
  console.log('[AI Benchmark] Starting benchmark...\n');

  // Initialize all components
  await aiModelGateway.initialize();
  await mlInferenceEngine.initialize();
  await hybridIngestionRouter.initialize();

  // Load test fixtures
  const fixtures = await loadFixtures();
  console.log(`[AI Benchmark] Loaded ${fixtures.length} test fixtures\n`);

  const results: Record<string, BenchmarkResult> = {
    RULE_ONLY: { route: 'RULE_ONLY', totalDocs: 0, successful: 0, failed: 0, avgLatencyMs: 0, avgTokens: 0, totalCostUsd: 0 },
    ML_ONLY: { route: 'ML_ONLY', totalDocs: 0, successful: 0, failed: 0, avgLatencyMs: 0, avgTokens: 0, totalCostUsd: 0 },
    HYBRID: { route: 'HYBRID', totalDocs: 0, successful: 0, failed: 0, avgLatencyMs: 0, avgTokens: 0, totalCostUsd: 0 },
  };

  // Test each routing mode
  for (const mode of ['RULE_ONLY', 'ML_ONLY', 'HYBRID'] as const) {
    console.log(`\n[AI Benchmark] Running ${mode} mode...`);
    const result = await runMode(mode, fixtures);
    results[mode] = result;
    console.log(`  Success: ${result.successful}/${result.totalDocs}`);
    console.log(`  Avg Latency: ${result.avgLatencyMs.toFixed(1)}ms`);
    console.log(`  Avg Tokens: ${result.avgTokens.toFixed(1)}`);
    console.log(`  Est. Cost: $${result.totalCostUsd.toFixed(6)}`);
  }

  // Print summary
  console.log('\n' + '='.repeat(60));
  console.log('[AI Benchmark] SUMMARY');
  console.log('='.repeat(60));
  console.log('Mode         | Docs | Success | Latency(ms) | Tokens | Cost($)');
  console.log('-------------|------|---------|-------------|--------|--------');
  for (const [mode, r] of Object.entries(results)) {
    console.log(`${mode.padEnd(12)} | ${r.totalDocs.toString().padStart(4)} | ${((r.successful/r.totalDocs)*100).toFixed(1).padStart(5)}% | ${r.avgLatencyMs.toFixed(1).padStart(11)} | ${r.avgTokens.toFixed(1).padStart(6)} | ${r.totalCostUsd.toFixed(6)}`);
  }

  // Persist benchmark
  await query(
    `INSERT INTO ai_benchmark_runs (mode, total_docs, successful, failed, avg_latency_ms, avg_tokens, total_cost_usd, timestamp, metadata)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      'RULE_ONLY',
      results.RULE_ONLY.totalDocs,
      results.RULE_ONLY.successful,
      results.RULE_ONLY.failed,
      results.RULE_ONLY.avgLatencyMs,
      results.RULE_ONLY.avgTokens,
      results.RULE_ONLY.totalCostUsd,
      new Date().toISOString(),
      JSON.stringify({})
    ]
  );

  console.log('\n[AI Benchmark] Done!');
  process.exit(0);
}

async function loadFixtures() {
  // Load from golden dataset or use built-in fixtures
  return [
    {
      id: 'fixture-1',
      text: 'TNEB Electricity Bill\nConsumer No: 1234567890\nConsumption: 2,500 units\nBilling Period: August 2024\nTotal: Rs 25,000',
      expectedType: 'ELECTRICITY_BILL',
      expectedActivity: 'GRID_ELECTRICITY',
      expectedQuantity: 2500,
      expectedUnit: 'kWh',
    },
    {
      id: 'fixture-2',
      text: 'Indian Oil Corporation\nProduct: Diesel HSD\nQuantity: 2,400 L\nRate: Rs 88.50/L\nAmount: Rs 2,12,400',
      expectedType: 'FUEL_INVOICE',
      expectedActivity: 'DIESEL_COMBUSTION',
      expectedQuantity: 2400,
      expectedUnit: 'L',
    },
    {
      id: 'fixture-3',
      text: 'GAIL India Ltd\nProduct: Natural Gas (PNG)\nQuantity: 10,000 SCM\nRate: Rs 35/SCM',
      expectedType: 'FUEL_INVOICE',
      expectedActivity: 'NATURAL_GAS_COMBUSTION',
      expectedQuantity: 10000,
      expectedUnit: 'SCM',
    },
    {
      id: 'fixture-4',
      text: 'Business Travel - Flight\nMumbai to Delhi\nDistance: 1,150 km\nClass: Economy\nDate: 2024-08-15',
      expectedType: 'TRAVEL_DOCUMENT',
      expectedActivity: 'BUSINESS_TRAVEL',
      expectedQuantity: 1150,
      expectedUnit: 'km',
    },
    {
      id: 'fixture-5',
      text: 'Waste Management Services\nLandfill disposal: 5.5 tonnes\nIncineration: 2.0 tonnes\nRecycling: 1.5 tonnes',
      expectedType: 'WASTE_MANIFEST',
      expectedActivity: 'WASTE_DISPOSAL',
      expectedQuantity: 5.5,
      expectedUnit: 'tonne',
    },
    // Add more fixtures
    ...Array.from({ length: 15 }, (_, i) => ({
      id: `fixture-${i + 6}`,
      text: `Test document ${i + 1} with quantity ${(i + 1) * 100} kWh consumption`,
      expectedType: 'ELECTRICITY_BILL',
      expectedActivity: 'GRID_ELECTRICITY',
      expectedQuantity: (i + 1) * 100,
      expectedUnit: 'kWh',
    })),
  ];
}

async function runMode(mode: 'RULE_ONLY' | 'ML_ONLY' | 'HYBRID', fixtures: any[]): Promise<BenchmarkResult> {
  let totalLatency = 0;
  let totalTokens = 0;
  let totalCost = 0;
  let successful = 0;
  let failed = 0;

  for (const fixture of fixtures) {
    const startTime = Date.now();

    try {
      let latency = 0;
      let tokens = 0;

      switch (mode) {
        case 'RULE_ONLY':
          // Use deterministic extraction only
          const deterministicResult = await runDeterministic(fixture);
          latency = Date.now() - startTime;
          tokens = 0;
          if (deterministicResult.success) successful++; else failed++;
          break;

        case 'ML_ONLY':
          // Use ML classifier only
          const mlResult = await runMLOnly(fixture);
          latency = Date.now() - startTime;
          tokens = 0; // ML doesn't use tokens
          if (mlResult.success) successful++; else failed++;
          break;

        case 'HYBRID':
          // Use full hybrid pipeline
          const hybridResult = await runHybrid(fixture);
          latency = Date.now() - startTime;
          tokens = hybridResult.tokens || 0;
          totalCost += hybridResult.cost || 0;
          if (hybridResult.success) successful++; else failed++;
          break;
      }

      totalLatency += latency;
      totalTokens += tokens;

    } catch (error) {
      console.error(`  Fixture ${fixture.id} failed:`, error);
      failed++;
    }
  }

  const totalDocs = fixtures.length;
  return {
    route: mode,
    totalDocs,
    successful,
    failed,
    avgLatencyMs: totalDocs > 0 ? totalLatency / totalDocs : 0,
    avgTokens: totalDocs > 0 ? totalTokens / totalDocs : 0,
    totalCostUsd: totalCost,
  };
}

async function runDeterministic(fixture: any) {
  // Simple rule-based extraction
  const quantityMatch = fixture.text.match(/(\d[\d,\.]*)\s*(kWh|units|L|SCM|kg|tonne|km)/i);
  const quantity = quantityMatch ? parseFloat(quantityMatch[1].replace(/,/g, '')) : null;
  const unit = quantityMatch ? quantityMatch[2].toLowerCase() : null;

  return {
    success: quantity !== null && unit !== null,
    quantity,
    unit,
  };
}

async function runMLOnly(fixture: any) {
  try {
    const result = await mlInferenceEngine.infer({
      description: fixture.text,
      documentType: fixture.expectedType,
    }, { modelType: 'activity_classification' });

    return {
      success: result.result.output.confidence > 0.5,
      predictedActivity: result.result.output.predictedActivity,
      confidence: result.result.output.confidence,
    };
  } catch (error) {
    return { success: false, error: String(error) };
  }
}

async function runHybrid(fixture: any) {
  // Check if AI is configured
  const health = aiModelGateway.getHealthStatus();
  const hasAI = health.some(h => h.status === 'healthy');

  if (!hasAI) {
    // Fallback to ML only
    const mlResult = await runMLOnly(fixture);
    return {
      success: mlResult.success,
      tokens: 0,
      cost: 0,
    };
  }

  try {
    const result = await aiModelGateway.generate(
      [
        { role: 'system', content: 'Extract carbon activity data. Return JSON only.' },
        { role: 'user', content: fixture.text }
      ],
      {
        responseFormat: { type: 'json_object' },
        temperature: 0.1,
        maxTokens: 2048,
        routingDecision: 'llm',
      }
    );

    const success = !!result.parsed;
    return {
      success,
      tokens: result.telemetry.inputTokens + result.telemetry.outputTokens,
      cost: result.telemetry.inputTokens * 0.000001 + result.telemetry.outputTokens * 0.000001, // rough estimate
    };
  } catch (error) {
    return { success: false, tokens: 0, cost: 0, error: String(error) };
  }
}

runBenchmark().catch(err => {
  console.error('[AI Benchmark] Error:', err);
  process.exit(1);
});