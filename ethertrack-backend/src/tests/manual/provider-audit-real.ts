import 'dotenv/config';
import { AIModelGateway } from '../../services/ai/modelGateway.mts';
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
  firstAttemptSuccess: number;
}

function generateUniquePrompt(seed: number): string {
  const variations = [
    'TNEB Electricity Bill Consumer No: 1234567890 Meter No: 9876543210 Billing Period: August 2024 Current Reading: 12500 Previous Reading: 10000 Consumption: 2,500 units Contract Demand: 50 KVA Energy Charges: Rs 15,000 Demand Charges: Rs 5,000 Total Amount: Rs 25,000 Address: 123 Industrial Estate, Chennai, Tamil Nadu, India GSTIN: 33AAACT1234A1Z5',
    'MSEDCL Electricity Bill Consumer No: 111222333 Meter No: 444555666 Billing Period: July 2024 Current Reading: 8500 Previous Reading: 6200 Consumption: 2,300 units Contract Demand: 40 KVA Energy Charges: Rs 13,800 Demand Charges: Rs 4,000 Total Amount: Rs 22,500 Address: 456 MIDC Area, Pune, Maharashtra, India GSTIN: 27AABCM1234B2Z6',
    'BESCOM Electricity Bill Consumer No: 777888999 Meter No: 000111222 Billing Period: June 2024 Current Reading: 15200 Previous Reading: 12800 Consumption: 2,400 units Contract Demand: 60 KVA Energy Charges: Rs 14,400 Demand Charges: Rs 6,000 Total Amount: Rs 26,800 Address: 789 Electronic City, Bangalore, Karnataka, India GSTIN: 29AABCB5678C3Z7',
    'IOCL Fuel Invoice Invoice No: INV-2024-001 Date: 15/08/2024 Supplier: IOCL Chennai Division Product: Diesel HSD Quantity: 2,400 L Rate: Rs 88.50/L Amount: Rs 2,12,400 GST: 18% (Rs 38,232) Total: Rs 2,50,632 Delivery: Factory Gate, Ambattur, Chennai GSTIN: 33AAACI1234B2Z6',
    'BPCL Fuel Invoice Invoice No: INV-2024-002 Date: 16/08/2024 Supplier: BPCL Mumbai Division Product: Petrol Quantity: 1,500 L Rate: Rs 102.30/L Amount: Rs 1,53,450 GST: 18% (Rs 27,621) Total: Rs 1,81,071 Delivery: Depot, Navi Mumbai GSTIN: 27AABCB5678C3Z7',
    'GAIL Gas Invoice Invoice No: INV-2024-003 Date: 17/08/2024 Supplier: GAIL India Ltd Product: PNG Quantity: 50,000 SCM Rate: Rs 45.50/SCM Amount: Rs 22,75,000 GST: 18% (Rs 4,09,500) Total: Rs 26,84,500 Delivery: Pipeline, Gujarat GSTIN: 24AABCG9012D4Z8',
  ];
  
  // Create unique prompt by appending a unique ID
  return variations[seed % variations.length] + `\n\nUniqueID: ${randomUUID().substring(0, 8)}`;
}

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

async function runExperimentReal(concurrency: number, numRequests: number): Promise<ExperimentResult> {
  console.log(`\n=== Experiment (REAL): concurrency=${concurrency}, requests=${numRequests} ===`);
  
  const gateway = new AIModelGateway({ enableCostTracking: true });
  await gateway.initialize();
  
  const limiter = new ConcurrencyLimiter({ maxConcurrency: concurrency, queueTimeoutMs: 300000 });
  const errors: Record<string, number> = {};
  const latencies: number[] = [];
  let successful = 0;
  let failed = 0;
  let retryRecovery = 0;
  let firstAttemptSuccess = 0;
  
  const makeRequest = async (requestNum: number): Promise<{ success: boolean; latency: number; error?: string; retries: number; firstAttempt: boolean }> => {
    const startTime = Date.now();
    let attempt = 0;
    let lastError: Error | null = null;
    let retries = 0;
    let firstAttempt = true;
    
    while (attempt < 3) {
      try {
        const result = await gateway.generate(
          [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: generateUniquePrompt(requestNum) }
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
        
        if (firstAttempt) firstAttemptSuccess++;
        if (retries > 0) retryRecovery++;
        successful++;
        return { success: true, latency, retries, firstAttempt };
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        const errorMsg = lastError.message;
        retries++;
        firstAttempt = false;
        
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
          const delay = Math.min(1000 * Math.pow(2, attempt - 1), 30000);
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    }
    
    failed++;
    return { success: false, latency: Date.now() - startTime, error: lastError?.message, retries, firstAttempt: false };
  };

  // Run requests with concurrency control
  const promises = Array.from({ length: numRequests }, (_, i) => 
    limiter.execute(() => makeRequest(i))
  );
  
  const results = await Promise.all(promises);
  
  // Calculate percentiles
  latencies.sort((a, b) => a - b);
  const p50 = latencies[Math.floor(latencies.length * 0.5)] || 0;
  const p95 = latencies[Math.floor(latencies.length * 0.95)] || 0;
  
  await gateway.shutdown();
  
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
    firstAttemptSuccess,
  };
}

async function main() {
  console.log('=== Provider Audit (REAL UNIQUE REQUESTS) - Milestone 5.7S ===\n');
  
  const concurrencyLevels = [1, 2];
  const numRequests = 10; // 10 unique requests per concurrency
  
  const results: ExperimentResult[] = [];
  
  for (const concurrency of concurrencyLevels) {
    const result = await runExperimentReal(concurrency, numRequests);
    results.push(result);
    
    console.log(`\n--- Results for concurrency=${concurrency} ---`);
    console.log(`  Successful: ${result.successful}/${result.totalRequests}`);
    console.log(`  Failed: ${result.failed}/${result.totalRequests}`);
    console.log(`  Success Rate: ${(result.successful / result.totalRequests * 100).toFixed(1)}%`);
    console.log(`  Errors: ${JSON.stringify(result.errors)}`);
    console.log(`  First Attempt Success: ${result.firstAttemptSuccess}/${result.totalRequests}`);
    console.log(`  Retry Recovery: ${result.retryRecovery}`);
    console.log(`  Final Success: ${result.finalSuccess}/${result.totalRequests}`);
    console.log(`  Latency p50: ${result.p50}ms`);
    console.log(`  Latency p95: ${result.p95}ms`);
    if (result.latencies.length > 0) {
      console.log(`  Latency min: ${result.latencies[0]}ms, max: ${result.latencies[result.latencies.length - 1]}ms`);
    }
    
    await new Promise(resolve => setTimeout(resolve, 15000));
  }
  
  // Summary table
  console.log('\n=== SUMMARY TABLE (REAL UNIQUE REQUESTS) ===');
  console.log('Concurrency | Success | 1stAtt | 503  | 429  | ECONNRESET | TIMEOUT | RetryRec | FinalSucc | p50ms   | p95ms');
  console.log('------------|---------|--------|------|------|------------|---------|----------|-----------|---------|--------');
  for (const r of results) {
    console.log(`${r.concurrency.toString().padStart(11)} | ${r.successful.toString().padStart(7)} | ${r.firstAttemptSuccess.toString().padStart(6)} | ${(r.errors['503'] || 0).toString().padStart(4)} | ${(r.errors['429'] || 0).toString().padStart(4)} | ${(r.errors['ECONNRESET'] || 0).toString().padStart(12)} | ${(r.errors['TIMEOUT'] || 0).toString().padStart(7)} | ${r.retryRecovery.toString().padStart(8)} | ${r.finalSuccess.toString().padStart(9)} | ${r.p50.toString().padStart(7)} | ${r.p95.toString().padStart(5)}`);
  }
  
  // Save results
  const fs = await import('fs');
  const path = await import('path');
  const outPath = path.join(process.cwd(), 'src/services/ai/benchmark/reports', `provider-audit-real-${Date.now()}.json`);
  fs.writeFileSync(outPath, JSON.stringify({
    timestamp: new Date().toISOString(),
    cacheEnabled: false,
    deduplicationBypassed: true,
    results,
  }, null, 2));
  console.log(`\nResults saved to: ${outPath}`);
}

main().catch(console.error);