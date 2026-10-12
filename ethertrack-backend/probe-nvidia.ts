/**
 * NVIDIA Provider Diagnostic Probe
 * 
 * Runs controlled tests at different concurrency levels to determine
 * the root cause of 503/429/ECONNRESET failures.
 */

import 'dotenv/config';
import { NvidiaProvider } from '../src/services/ai/nvidiaProvider';

async function runProbe() {
  console.log('=== NVIDIA Provider Diagnostic Probe ===\n');
  
  // Check environment
  console.log('Environment Configuration:');
  console.log('  AI_PROVIDER:', process.env.AI_PROVIDER);
  console.log('  AI_BASE_URL:', process.env.AI_BASE_URL);
  console.log('  AI_MODEL:', process.env.AI_MODEL);
  console.log('  AI_TIMEOUT_MS:', process.env.AI_TIMEOUT_MS);
  console.log('  AI_MAX_TOKENS:', process.env.AI_MAX_TOKENS);
  console.log('  AI_TEMPERATURE:', process.env.AI_TEMPERATURE);
  console.log('');
  
  // Initialize provider
  const { NvidiaProvider } = await import('./src/services/ai/nvidiaProvider');
  const provider = new NvidiaProvider();
  
  const config = {
    provider: 'nvidia' as const,
    baseUrl: process.env.AI_BASE_URL || '',
    apiKey: process.env.AI_API_KEY || '',
    model: process.env.AI_MODEL || 'nemotron-3-ultra',
    modelType: 'chat' as const,
    timeoutMs: parseInt(process.env.AI_TIMEOUT_MS || '300000', 10),
    maxTokens: parseInt(process.env.AI_MAX_TOKENS || '4096', 10),
    temperature: parseFloat(process.env.AI_TEMPERATURE || '0.1'),
  };
  
  if (!config.baseUrl || !config.apiKey) {
    console.error('ERROR: NVIDIA provider not configured');
    process.exit(1);
  }
  
  console.log('Initializing provider...');
  await provider.initialize(config);
  console.log('Provider initialized successfully\n');
  
  // Test at different concurrency levels
  const concurrencyLevels = [1, 2, 3, 5];
  const requestsPerLevel = 10;
  
  const simplePrompt = 'What is 2+2? Answer in one word.';
  
  for (const concurrency of concurrencyLevels) {
    console.log(`\n=== Concurrency Level: ${concurrency} ===`);
    
    const results = await runConcurrencyTest(provider, concurrency, requestsPerLevel, simplePrompt);
    
    console.log(`Results for concurrency ${concurrency}:`);
    console.log(`  Total requests: ${results.total}`);
    console.log(`  Successful: ${results.successful}`);
    console.log(`  Failed: ${results.failed}`);
    console.log(`  503 errors: ${results.errors503}`);
    console.log(`  429 errors: ${results.errors429}`);
    console.log(`  502 errors: ${results.errors502}`);
    console.log(`  ECONNRESET: ${results.econnreset}`);
    console.log(`  Timeouts: ${results.timeouts}`);
    console.log(`  Success rate: ${((results.successful / results.total) * 100).toFixed(1)}%`);
    console.log(`  Avg latency: ${results.avgLatency.toFixed(0)}ms`);
    console.log(`  p50 latency: ${results.p50Latency}ms`);
    console.log(`  p95 latency: ${results.p95Latency}ms`);
    console.log(`  p99 latency: ${results.p99Latency}ms`);
    
    if (results.failed > 0) {
      console.log('  Failure details:');
      for (const [code, count] of Object.entries(results.errorCodes)) {
        console.log(`    ${code}: ${count}`);
      }
    }
  }
  
  // Also test with different request shapes
  console.log('\n=== Request Shape Ablation ===\n');
  await runShapeAblation(provider);
}

async function runConcurrencyTest(provider: any, concurrency: number, totalRequests: number, prompt: string) {
  const results = {
    total: 0,
    successful: 0,
    failed: 0,
    errors503: 0,
    errors429: 0,
    errors502: 0,
    econnreset: 0,
    timeouts: 0,
    errorCodes: {} as Record<string, number>,
    latencies: [] as number[],
  };
  
  const runRequest = async (index: number) => {
    const startTime = Date.now();
    results.total++;
    
    try {
      const response = await (provider as any).chat({
        messages: [{ role: 'user', content: prompt }],
        maxTokens: 10,
        temperature: 0,
      });
      
      const latency = Date.now() - startTime;
      results.latencies.push(latency);
      results.successful++;
      
    } catch (error: any) {
      results.failed++;
      const code = error.code || error.statusCode || error.message?.includes('503') ? '503' : 
                    error.message?.includes('429') ? '429' :
                    error.message?.includes('502') ? '502' :
                    error.message?.includes('ECONNRESET') ? 'ECONNRESET' :
                    error.message?.includes('timeout') || error.message?.includes('ETIMEDOUT') ? 'TIMEOUT' :
                    'UNKNOWN';
      
      results.errorCodes[code] = (results.errorCodes[code] || 0) + 1;
      
      if (code === '503') results.errors503++;
      else if (code === '429') results.errors429++;
      else if (code === '502') results.errors502++;
      else if (code === 'ECONNRESET') results.econnreset++;
      else if (code === 'TIMEOUT') results.timeouts++;
    }
    
    results.total++;
  };
  
  // Run with controlled concurrency
  for (let i = 0; i < totalRequests; i += concurrency) {
    const batch = Math.min(concurrency, totalRequests - i);
    const promises: Promise<void>[] = [];
    
    for (let j = 0; j < batch; j++) {
      promises.push(runRequest(j + i));
    }
    
    await Promise.allSettled(promises);
    
    // Small delay between batches
    if (i + batch < totalRequests) {
      await new Promise(r => setTimeout(r, 100));
    }
  }
  
  // Calculate percentiles
  results.latencies.sort((a, b) => a - b);
  results.avgLatency = results.latencies.length > 0 
    ? results.latencies.reduce((a, b) => a + b, 0) / results.latencies.length 
    : 0;
  results.p50Latency = results.latencies[Math.floor(results.latencies.length * 0.5)] || 0;
  results.p95Latency = results.latencies[Math.floor(results.latencies.length * 0.95)] || 0;
  results.p99Latency = results.latencies[Math.floor(results.latencies.length * 0.99)] || 0;
  
  return results;
}

async function runShapeAblation(provider: any) {
  const prompts = [
    { name: 'tiny', prompt: 'Hi', tokens: 5 },
    { name: 'small', prompt: 'What is 2+2?', tokens: 20 },
    { name: 'medium', prompt: 'Explain carbon accounting in 100 words.', tokens: 200 },
    { name: 'large', prompt: 'Write a detailed report on carbon accounting standards including GHG Protocol, ISO 14064, and PCAF.', tokens: 500 },
  ];
  
  for (const p of prompts) {
    console.log(`\n  Testing prompt: ${p.name} (${p.tokens} tokens max)`);
    
    let success = 0;
    let failed = 0;
    const latencies: number[] = [];
    
    for (let i = 0; i < 5; i++) {
      const startTime = Date.now();
      try {
        await (provider as any).chat({
          messages: [{ role: 'user', content: p.prompt }],
          maxTokens: p.tokens,
          temperature: 0,
        });
        success++;
        latencies.push(Date.now() - startTime);
      } catch (error) {
        failed++;
      }
    }
    
    latencies.sort((a, b) => a - b);
    const avg = latencies.length > 0 ? latencies.reduce((a, b) => a + b, 0) / latencies.length : 0;
    const p50 = latencies[Math.floor(latencies.length * 0.5)] || 0;
    const p95 = latencies[Math.floor(latencies.length * 0.95)] || 0;
    
    console.log(`    Success: ${success}/5, Failed: ${failed}/5, Avg: ${avg.toFixed(0)}ms, p50: ${p50}ms, p95: ${p95}ms`);
  }
  
  // Test streaming vs non-streaming
  console.log('\n  Testing streaming vs non-streaming:');
  for (const streaming of [false, true]) {
    let success = 0;
    let failed = 0;
    
    for (let i = 0; i < 3; i++) {
      try {
        await (provider as any).chat({
          messages: [{ role: 'user', content: 'Count to 5.' }],
          maxTokens: 50,
          temperature: 0,
          stream: streaming,
        });
        success++;
      } catch (error) {
        failed++;
      }
    }
    console.log(`    Streaming=${streaming}: Success=${success}/3, Failed=${failed}/3`);
  }
  
  // Test temperature
  console.log('\n  Testing temperature:');
  for (const temp of [0, 0.1, 0.5, 1.0]) {
    let success = 0;
    let failed = 0;
    
    for (let i = 0; i < 3; i++) {
      try {
        await (provider as any).chat({
          messages: [{ role: 'user', content: 'What is the capital of France?' }],
          maxTokens: 20,
          temperature: temp,
        });
        success++;
      } catch (error) {
        failed++;
      }
    }
    console.log(`    Temperature=${temp}: Success=${success}/3, Failed=${failed}/3`);
  }
  
  // Test max_tokens
  console.log('\n  Testing max_tokens:');
  for (const tokens of [10, 50, 200, 1000, 4096]) {
    let success = 0;
    let failed = 0;
    
    for (let i = 0; i < 3; i++) {
      try {
        await (provider as any).chat({
          messages: [{ role: 'user', content: 'Write a short story.' }],
          maxTokens: tokens,
          temperature: 0.5,
        });
        success++;
      } catch (error) {
        failed++;
      }
    }
    console.log(`    max_tokens=${tokens}: Success=${success}/3, Failed=${failed}/3`);
  }
}

// Run the probe
runProbe().catch(console.error);