import 'dotenv/config';
import { aiModelGateway } from '../../services/ai/modelGateway.mts';
import { modelRegistry } from '../../services/ai/modelRegistry';
import { ConcurrencyLimiter } from '../../services/ai/resilience';
import { randomUUID } from 'crypto';

interface ExperimentResult {
  concurrency: number;
  totalRequests: number;
  successful: number;
  failed: number;
  errors: Record<string, number>;
  latencies: number[];
  retryRecovery: number;
  finalSuccess: number;
  p50: number;
  p95: number;
}

async function runExperiment(concurrency: number, numRequests: number): Promise<ExperimentResult> {
  console.log(`\n=== Experiment: concurrency=${concurrency}, requests=${numRequests} ===`);
  
  const limiter = new ConcurrencyLimiter({ maxConcurrency: concurrency, queueTimeoutMs: 300000 });
  const errors: Record<string, number> = {};
  const latencies: number[] = [];
  let successful = 0;
  let failed = 0;
  let retryRecovery = 0;
  
  const testPrompt = {
    role: 'user' as const,
    content: 'Extract carbon activity data from this document: TNEB Electricity Bill\nConsumer No: 1234567890\nMeter No: 9876543210\nBilling Period: August 2024\nCurrent Reading: 12500\nPrevious Reading: 10000\nConsumption: 2,500 units\nContract Demand: 50 KVA\nEnergy Charges: Rs 15,000\nDemand Charges: Rs 5,000\nTotal Amount: Rs 25,000\nAddress: 123 Industrial Estate, Chennai, Tamil Nadu, India\nGSTIN: 33AAACT1234A1Z5'
  };

  const systemPrompt = `You are EtherTrack's Carbon Intelligence AI. Extract structured carbon activity data from enterprise documents.

CRITICAL RULES:
1. NEVER calculate or output authoritative CO2e values.
2. NEVER invent emission factors, factor versions, methodology versions, or calculation hashes.
3. ONLY extract information explicitly present in the source document with clear evidence.
4. If a field cannot be grounded in source evidence, set value to null and confidence to low.
5. Return ONLY valid JSON matching the specified schema.

Output schema:
{
  "documentClassification": {
    "documentType": "ELECTRICITY_BILL|FUEL_INVOICE|PURCHASE_INVOICE|FREIGHT_INVOICE|WASTE_MANIFEST|TRAVEL_DOCUMENT|PRODUCTION_REPORT|ERP_EXPORT|BANK_STATEMENT|UNKNOWN|MULTI_ACTIVITY_DOCUMENT",
    "confidence": 0.0-1.0,
    "alternativeTypes": [{"documentType": "...", "confidence": 0.0-1.0}],
    "reasoning": ["evidence-based reasons"],
    "detectedSignals": ["keywords/patterns found"],
    "extractionStrategy": "TEXT|TABLE|OCR|MULTIMODAL|HYBRID|STRUCTURED_FILE"
  },
  "activities": [
    {
      "activityId": "unique-id",
      "reconstructedActivity": {
        "fields": {
          "activityType": {"value": "GRID_ELECTRICITY|DIESEL_COMBUSTION|...", "confidence": 0.0-1.0, "source": {"rawText": "...", "extractionMethod": "AI"}, "extractionMethod": "AI", "normalized": false},
          "quantity": {"value": 14820, "confidence": 0.0-1.0, "source": {"rawText": "14,820 kWh", "extractionMethod": "AI"}, "extractionMethod": "AI", "normalized": false},
          "unit": {"value": "kWh", "confidence": 0.0-1.0, "source": {"rawText": "kWh", "extractionMethod": "AI"}, "extractionMethod": "AI", "normalized": false},
          "activityDate": {"value": "2024-08-15", "confidence": 0.0-1.0, "source": {"rawText": "15/08/2024", "extractionMethod": "AI"}, "extractionMethod": "AI", "normalized": false},
          "geography": {"value": "IN", "confidence": 0.0-1.0, "source": {"rawText": "Mumbai, Maharashtra", "extractionMethod": "AI"}, "extractionMethod": "AI", "normalized": false},
          "region": {"value": "Maharashtra", "confidence": 0.0-1.0, "source": {...}, "extractionMethod": "AI", "normalized": false},
          "city": {"value": "Mumbai", "confidence": 0.0-1.0, "source": {...}, "extractionMethod": "AI", "normalized": false},
          "scope": {"value": 2, "confidence": 0.0-1.0, "source": {...}, "extractionMethod": "AI", "normalized": false},
          "category": {"value": "Purchased Electricity", "confidence": 0.0-1.0, "source": {...}, "extractionMethod": "AI", "normalized": false},
          "supplier": {"value": "MSEDCL", "confidence": 0.0-1.0, "source": {"rawText": "MSEDCL", "extractionMethod": "AI"}, "extractionMethod": "AI", "normalized": false},
          "reportedCo2e": {"value": "12.5", "confidence": 0.0-1.0, "source": {"rawText": "12.5 tCO2e", "extractionMethod": "AI"}, "extractionMethod": "AI", "normalized": false}
        },
        "completenessScore": 0.0-1.0,
        "missingRequiredFields": [],
        "derivations": [],
        "readyForCalculation": true
      },
      "documentProvenance": {
        "documentId": "doc-123",
        "page": 1,
        "sheet": "Sheet1",
        "row": 5,
        "lineItemIndex": 0,
        "rawTextSnippet": "relevant excerpt"
      },
      "confidence": {
        "documentClassification": 0.9,
        "textExtraction": 0.85,
        "quantityExtraction": 0.95,
        "unitDetection": 0.95,
        "activityClassification": 0.9,
        "temporalResolution": 0.8,
        "geographyResolution": 0.85,
        "hierarchyResolution": 0.7,
        "overall": 0.87,
        "confidenceBand": "HIGH_CONFIDENCE",
        "criticalFieldWeights": {}
      },
      "classification": {
        "activityType": "GRID_ELECTRICITY",
        "scope": 2,
        "category": "Purchased Electricity",
        "confidence": 0.9,
        "alternatives": []
      },
      "anomalies": [],
      "sourceClaims": {
        "reportedCo2e": {"value": "12.5", "unit": "tCO2e", "rawText": "12.5 tCO2e"},
        "reportedFactor": {"value": "0.82", "unit": "kgCO2e/kWh", "rawText": "Emission factor: 0.82 kgCO2e/kWh"},
        "reportedMethodology": "GHG Protocol",
        "rawText": "original document text containing claims"
      }
    }
  ],
  "confidence": {
    "documentClassification": 0.9,
    "textExtraction": 0.85,
    "quantityExtraction": 0.95,
    "unitDetection": 0.95,
    "activityClassification": 0.9,
    "temporalResolution": 0.8,
    "geographyResolution": 0.85,
    "hierarchyResolution": 0.7,
    "overall": 0.87,
    "confidenceBand": "HIGH_CONFIDENCE",
    "criticalFieldWeights": {}
  },
  "warnings": [],
  "unresolvedAmbiguities": [],
  "documentMetadata": {
    "documentId": "doc-123",
    "fileName": "electricity_bill_aug2024.pdf",
    "mimeType": "application/pdf",
    "fileSize": 102400,
    "documentHash": "sha256..."
  }
}`;

  const makeRequest = async (requestNum: number): Promise<{ success: boolean; latency: number; error?: string }> => {
    const startTime = Date.now();
    let attempt = 0;
    let lastError: Error | null = null;
    
    while (attempt < 3) {
      try {
        const result = await aiModelGateway.generate(
          [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: testPrompt.content }
          ],
          {
            responseFormat: { type: 'json_object' },
            temperature: 0.1,
            maxTokens: 4096,
            routingDecision: 'llm',
            organizationId: '00000000-0000-0000-0000-000000000001',
            userId: '00000000-0000-0000-0000-000000000002',
            promptVersion: '1.0.0',
            schemaVersion: '1.0.0',
          }
        );
        
        const latency = Date.now() - startTime;
        latencies.push(latency);
        
        if (attempt > 0) {
          retryRecovery++;
        }
        successful++;
        return { success: true, latency };
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        const errorMsg = lastError.message;
        
        // Categorize error
        if (errorMsg.includes('503') || errorMsg.includes('SERVICE_UNAVAILABLE') || errorMsg.includes('Service temporarily overloaded')) {
          errors['503'] = (errors['503'] || 0) + 1;
        } else if (errorMsg.includes('429') || errorMsg.includes('RATE_LIMITED')) {
          errors['429'] = (errors['429'] || 0) + 1;
        } else if (errorMsg.includes('ECONNRESET') || errorMsg.includes('connection reset')) {
          errors['ECONNRESET'] = (errors['ECONNRESET'] || 0) + 1;
        } else if (errorMsg.includes('timeout') || errorMsg.includes('ETIMEDOUT')) {
          errors['TIMEOUT'] = (errors['TIMEOUT'] || 0) + 1;
        } else {
          errors['OTHER'] = (errors['OTHER'] || 0) + 1;
        }
        
        attempt++;
        if (attempt < 3) {
          // Exponential backoff
          const delay = Math.min(1000 * Math.pow(2, attempt - 1), 30000);
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    }
    
    failed++;
    return { success: false, latency: Date.now() - startTime, error: lastError?.message };
  };

  // Run requests with concurrency control
  const promises = Array.from({ length: numRequests }, (_, i) => 
    limiter.execute(() => makeRequest(i))
  );
  
  await Promise.all(promises);
  
  // Calculate percentiles
  latencies.sort((a, b) => a - b);
  const p50 = latencies[Math.floor(latencies.length * 0.5)] || 0;
  const p95 = latencies[Math.floor(latencies.length * 0.95)] || 0;
  
  return {
    concurrency,
    totalRequests: numRequests,
    successful,
    failed,
    errors,
    latencies,
    retryRecovery,
    finalSuccess: successful,
    p50,
    p95,
  };
}

async function main() {
  console.log('=== Provider Audit - Milestone 5.7S ===\n');
  
  // Print current configuration
  console.log('=== CURRENT CONFIGURATION ===');
  const health = aiModelGateway.getHealthStatus();
  for (const h of health) {
    console.log(`Provider: ${h.provider}/${h.model}`);
    console.log(`  Status: ${h.status}`);
    console.log(`  Latency: ${h.latencyMs || 'N/A'}ms`);
  }
  
  const enabledProviders = modelRegistry.getEnabledProviders();
  console.log('\nEnabled Providers:');
  for (const p of enabledProviders) {
    console.log(`  ${p.config.provider}: ${p.config.model}`);
    console.log(`    baseUrl: ${p.config.baseUrl}`);
    console.log(`    timeoutMs: ${p.config.timeoutMs}`);
    console.log(`    maxTokens: ${p.config.maxTokens}`);
    console.log(`    temperature: ${p.config.temperature}`);
    console.log(`    priority: ${p.priority}`);
  }
  
  const defaultProvider = modelRegistry.getDefaultProvider();
  console.log(`\nDefault Provider: ${defaultProvider?.getConfig()?.provider || 'none'}`);
  
  // Check secondary provider
  const secondaryUrl = process.env.AI_BASE_URL_SECONDARY;
  const secondaryKey = process.env.AI_API_KEY_SECONDARY;
  console.log('\nSecondary Provider:');
  console.log(`  Configured: ${secondaryUrl && secondaryKey ? 'YES' : 'NO'}`);
  if (secondaryUrl && secondaryKey) {
    console.log(`  baseUrl: ${secondaryUrl}`);
    console.log(`  model: ${process.env.AI_MODEL_SECONDARY || 'gpt-4o-mini'}`);
  } else {
    console.log('  SECONDARY_PROVIDER_NOT_CONFIGURED');
  }
  
  // Print retry/circuit breaker config
  console.log('\n=== RETRY & CIRCUIT BREAKER CONFIG ===');
  console.log('DEFAULT_RETRY_POLICY:');
  console.log('  maxAttempts: 5');
  console.log('  baseDelayMs: 1000');
  console.log('  maxDelayMs: 30000');
  console.log('FIVE03_RETRY_POLICY:');
  console.log('  maxAttempts: 5');
  console.log('  baseDelayMs: 2000');
  console.log('  maxDelayMs: 30000');
  console.log('DEFAULT_CIRCUIT_BREAKER_CONFIG:');
  console.log('  failureThreshold: 20');
  console.log('  successThreshold: 3');
  console.log('  timeoutMs: 60000');
  console.log('  halfOpenMaxRequests: 5');
  
  // Run experiments
  const concurrencyLevels = [1, 2, 3, 5];
  const numRequests = 20;
  
  const results: ExperimentResult[] = [];
  
  for (const concurrency of concurrencyLevels) {
    const result = await runExperiment(concurrency, numRequests);
    results.push(result);
    
    console.log(`\n--- Results for concurrency=${concurrency} ---`);
    console.log(`  Successful: ${result.successful}/${result.totalRequests}`);
    console.log(`  Failed: ${result.failed}/${result.totalRequests}`);
    console.log(`  Success Rate: ${(result.successful / result.totalRequests * 100).toFixed(1)}%`);
    console.log(`  Errors: ${JSON.stringify(result.errors)}`);
    console.log(`  Retry Recovery: ${result.retryRecovery}`);
    console.log(`  Final Success: ${result.finalSuccess}/${result.totalRequests}`);
    console.log(`  Latency p50: ${result.p50}ms`);
    console.log(`  Latency p95: ${result.p95}ms`);
    if (result.latencies.length > 0) {
      console.log(`  Latency min: ${result.latencies[0]}ms, max: ${result.latencies[result.latencies.length - 1]}ms`);
    }
    
    // Small delay between experiments
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
  
  // Summary table
  console.log('\n=== SUMMARY TABLE ===');
  console.log('Concurrency | Success | 503  | 429  | ECONNRESET | TIMEOUT | RetryRec | FinalSucc | p50ms | p95ms');
  console.log('------------|---------|------|------|------------|---------|----------|-----------|-------|------');
  for (const r of results) {
    console.log(`${r.concurrency.toString().padStart(11)} | ${r.successful.toString().padStart(7)} | ${(r.errors['503'] || 0).toString().padStart(4)} | ${(r.errors['429'] || 0).toString().padStart(4)} | ${(r.errors['ECONNRESET'] || 0).toString().padStart(12)} | ${(r.errors['TIMEOUT'] || 0).toString().padStart(7)} | ${r.retryRecovery.toString().padStart(8)} | ${r.finalSuccess.toString().padStart(9)} | ${r.p50.toString().padStart(5)} | ${r.p95.toString().padStart(5)}`);
  }
  
  // Save results
  const fs = await import('fs');
  const path = await import('path');
  const outPath = path.join(process.cwd(), 'src/services/ai/benchmark/reports', `provider-audit-${Date.now()}.json`);
  fs.writeFileSync(outPath, JSON.stringify({
    timestamp: new Date().toISOString(),
    configuration: {
      primaryProvider: enabledProviders[0]?.config.provider,
      primaryModel: enabledProviders[0]?.config.model,
      primaryBaseUrl: enabledProviders[0]?.config.baseUrl,
      primaryTimeoutMs: enabledProviders[0]?.config.timeoutMs,
      primaryMaxTokens: enabledProviders[0]?.config.maxTokens,
      secondaryConfigured: !!secondaryUrl && !!secondaryKey,
      retryPolicy: { maxAttempts: 5, baseDelayMs: 1000, maxDelayMs: 30000 },
      circuitBreaker: { failureThreshold: 20, successThreshold: 3, timeoutMs: 60000 },
      benchmarkConcurrency: 3,
    },
    results,
  }, null, 2));
  console.log(`\nResults saved to: ${outPath}`);
}

main().catch(console.error);