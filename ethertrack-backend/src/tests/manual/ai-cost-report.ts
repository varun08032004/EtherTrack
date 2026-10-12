import { aiModelGateway } from '../services/ai/modelGateway';
import { mlInferenceEngine } from '../services/ml/mlInference';
import { safeQuery as query } from '../../db/pool';

async function runCostReport() {
  console.log('[AI Cost Report] Generating cost report...\n');

  // Initialize
  await aiModelGateway.initialize();
  await mlInferenceEngine.initialize();

  // Get cost tracking from gateway
  const costTracking = aiModelGateway.getCostTracking();
  
  console.log('[AI Cost Report] Session Cost Tracking:');
  console.log('='.repeat(50));
  console.log(`Documents Processed:     ${costTracking.documentsProcessed}`);
  console.log(`Records Processed:       ${costTracking.recordsProcessed}`);
  console.log(`Deterministic Route:     ${costTracking.deterministicCount}`);
  console.log(`ML Route:                ${costTracking.mlCount}`);
  console.log(`LLM Route:               ${costTracking.llmCount}`);
  console.log(`Human Review:            ${costTracking.humanReviewCount}`);
  console.log(`Total Tokens:            ${costTracking.totalTokensUsed.toLocaleString()}`);
  console.log(`  Input Tokens:          ${costTracking.totalInputTokens.toLocaleString()}`);
  console.log(`  Output Tokens:         ${costTracking.totalOutputTokens.toLocaleString()}`);
  console.log(`Estimated AI Cost:       $${costTracking.estimatedAiCostUsd.toFixed(6)}`);
  console.log(`Avg Latency:             ${costTracking.averageLatencyMs.toFixed(1)}ms`);
  console.log(`Avg Tokens/Document:     ${costTracking.averageTokensPerDocument.toFixed(1)}`);
  console.log(`Avg AI Calls/Document:   ${costTracking.averageAiCallsPerDocument.toFixed(2)}`);

  // Get database metrics
  console.log('\n[AI Cost Report] Database Metrics (Last 30 Days):');
  console.log('='.repeat(50));

  try {
    const { rows } = await query(`
      SELECT 
        COUNT(*) as total_invocations,
        COUNT(*) FILTER (WHERE status = 'success') as successful,
        COUNT(*) FILTER (WHERE status = 'error') as failed,
        COUNT(*) FILTER (WHERE status = 'fallback') as fallback,
        SUM(input_tokens) as total_input_tokens,
        SUM(output_tokens) as total_output_tokens,
        AVG(latency_ms) as avg_latency_ms,
        SUM(estimated_cost_usd) as total_estimated_cost,
        routing_decision,
        provider
      FROM ai_model_invocations
      WHERE timestamp >= NOW() - INTERVAL '30 days'
      GROUP BY routing_decision, provider
      ORDER BY total_invocations DESC
    `);

    console.log('\nBy Route & Provider:');
    console.log('Route         | Provider    | Invocations | Success | Fallback | Tokens | Avg Latency | Est. Cost');
    console.log('--------------|-------------|-------------|---------|----------|--------|-------------|----------');
    for (const row of rows) {
      console.log(
        `${(row.routing_decision || 'unknown').padEnd(13)} | ` +
        `${(row.provider || 'unknown').padEnd(11)} | ` +
        `${String(row.total_invocations).padStart(11)} | ` +
        `${String(row.successful).padStart(7)} | ` +
        `${String(row.fallback).padStart(8)} | ` +
        `${String(row.total_input_tokens + row.total_output_tokens).padStart(6)} | ` +
        `${String(Math.round(row.avg_latency_ms || 0)).padStart(11)}ms | ` +
        `$${Number(row.total_estimated_cost || 0).toFixed(6)}`
      );
    }

    // Organization breakdown
    const { rows: orgRows } = await query(`
      SELECT 
        organization_id,
        COUNT(*) as invocations,
        SUM(input_tokens + output_tokens) as total_tokens,
        SUM(estimated_cost_usd) as total_cost,
        COUNT(DISTINCT DATE(timestamp)) as active_days
      FROM ai_model_invocations
      WHERE timestamp >= NOW() - INTERVAL '30 days'
      GROUP BY organization_id
      ORDER BY total_cost DESC
      LIMIT 20
    `);

    console.log('\nTop Organizations by Cost:');
    console.log('Organization ID                    | Invocations | Tokens | Cost($) | Active Days');
    console.log('-----------------------------------|-------------|--------|---------|------------');
    for (const row of orgRows) {
      console.log(
        `${row.organization_id.padEnd(35)} | ` +
        `${String(row.invocations).padStart(11)} | ` +
        `${String(row.total_tokens).padStart(6)} | ` +
        `$${Number(row.total_cost || 0).toFixed(4).padStart(7)} | ` +
        `${String(row.active_days).padStart(11)}`
      );
    }

    // Daily trend
    const { rows: dailyRows } = await query(`
      SELECT 
        DATE(timestamp) as day,
        COUNT(*) as invocations,
        SUM(input_tokens + output_tokens) as tokens,
        SUM(estimated_cost_usd) as cost
      FROM ai_model_invocations
      WHERE timestamp >= NOW() - INTERVAL '30 days'
      GROUP BY DATE(timestamp)
      ORDER BY day DESC
      LIMIT 14
    `);

    console.log('\nLast 14 Days Trend:');
    console.log('Date       | Invocations | Tokens | Cost($)');
    console.log('-----------|-------------|--------|--------');
    for (const row of dailyRows) {
      console.log(
        `${row.day} | ` +
        `${String(row.invocations).padStart(11)} | ` +
        `${String(row.tokens).padStart(6)} | ` +
        `$${Number(row.cost || 0).toFixed(6)}`
      );
    }

    // ML metrics
    const { rows: mlRows } = await query(`
      SELECT 
        model_name,
        model_version,
        COUNT(*) as inferences,
        AVG(latency_ms) as avg_latency,
        AVG(confidence) as avg_confidence,
        COUNT(*) FILTER (WHERE status = 'error') as errors
      FROM ml_inference_events
      WHERE timestamp >= NOW() - INTERVAL '30 days'
      GROUP BY model_name, model_version
      ORDER BY inferences DESC
    `);

    console.log('\nML Model Performance:');
    console.log('Model                    | Version    | Inferences | Avg Latency | Avg Conf | Errors');
    console.log('-------------------------|------------|------------|-------------|----------|-------');
    for (const row of mlRows) {
      console.log(
        `${row.model_name.padEnd(23)} | ` +
        `${row.model_version.padEnd(10)} | ` +
        `${String(row.inferences).padStart(10)} | ` +
        `${String(Math.round(row.avg_latency || 0)).padStart(11)}ms | ` +
        `${(Number(row.avg_confidence) * 100).toFixed(1).padStart(7)}% | ` +
        `${String(row.errors).padStart(6)}`
      );
    }

  } catch (error) {
    console.error('[AI Cost Report] Database query error:', error);
  }

  // ML cost tracking
  try {
    const { rows } = await query(`
      SELECT 
        SUM(total_inferences) as total_ml_inferences,
        SUM(estimated_cost_usd) as total_ml_cost
      FROM ml_cost_daily
      WHERE date >= CURRENT_DATE - INTERVAL '30 days'
    `);

    if (rows.length > 0 && rows[0].total_ml_inferences) {
      console.log('\nML Cost Summary (30 days):');
      console.log(`  Total ML Inferences: ${rows[0].total_ml_inferences}`);
      console.log(`  Estimated ML Cost: $${Number(rows[0].total_ml_cost || 0).toFixed(6)}`);
    }
  } catch (error) {
    // ML cost table might not have data yet
  }

  console.log('\n[AI Cost Report] Done!');
  process.exit(0);
}

runCostReport().catch(err => {
  console.error('[AI Cost Report] Fatal error:', err);
  process.exit(1);
});