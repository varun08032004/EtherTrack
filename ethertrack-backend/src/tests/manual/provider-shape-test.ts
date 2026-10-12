import 'dotenv/config';
import { AIModelGateway } from '../../services/ai/modelGateway.mts';
import { randomUUID } from 'crypto';

interface ShapeResult {
  name: string;
  totalRequests: number;
  successful: number;
  failed: number;
  latencies: number[];
  p50: number;
  p95: number;
  avgRetries: number;
}

async function testShape(name: string, systemPrompt: string, userPrompt: string, maxTokens: number, streaming: boolean, numRequests: number): Promise<ShapeResult> {
  console.log(`\n=== Shape Test: ${name} ===`);
  console.log(`  maxTokens: ${maxTokens}, streaming: ${streaming}`);
  
  const gateway = new AIModelGateway({ enableCostTracking: true });
  await gateway.initialize();
  
  const latencies: number[] = [];
  let successful = 0;
  let failed = 0;
  let totalRetries = 0;
  
  for (let i = 0; i < numRequests; i++) {
    const startTime = Date.now();
    let attempt = 0;
    let retries = 0;
    let lastError: Error | null = null;
    
    while (attempt < 3) {
      try {
        const result = await gateway.generate(
          [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
          ],
          {
            responseFormat: { type: 'json_object' },
            temperature: 0.1,
            maxTokens,
            stream: streaming,
            routingDecision: 'llm',
            organizationId: '00000000-0000-0000-0000-000000000001',
            userId: '00000000-0000-0000-0000-000000000002',
            promptVersion: '1.0.0',
            schemaVersion: '1.0.0',
          }
        );
        
        const latency = Date.now() - startTime;
        latencies.push(latency);
        totalRetries += retries;
        
        if (retries === 0) {
          // first attempt success
        }
        successful++;
        break;
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        retries++;
        attempt++;
        if (attempt < 3) {
          const delay = Math.min(1000 * Math.pow(2, attempt - 1), 30000);
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      }
    }
    
    if (attempt >= 3) {
      failed++;
    }
    
    // Small delay between requests
    await new Promise(resolve => setTimeout(resolve, 2000));
  }
  
  await gateway.shutdown();
  
  latencies.sort((a, b) => a - b);
  const p50 = latencies[Math.floor(latencies.length * 0.5)] || 0;
  const p95 = latencies[Math.floor(latencies.length * 0.95)] || 0;
  
  return {
    name,
    totalRequests: numRequests,
    successful,
    failed,
    latencies,
    p50,
    p95,
    avgRetries: numRequests > 0 ? totalRetries / numRequests : 0,
  };
}

async function main() {
  console.log('=== Request Shape Test - Milestone 5.7S ===\n');
  
  const smallPrompt = 'Extract carbon data: TNEB Bill 2500 units Aug 2024 Chennai';
  
  const normalPrompt = 'Extract carbon activity data from this document: TNEB Electricity Bill\nConsumer No: 1234567890\nMeter No: 9876543210\nBilling Period: August 2024\nCurrent Reading: 12500\nPrevious Reading: 10000\nConsumption: 2,500 units\nContract Demand: 50 KVA\nEnergy Charges: Rs 15,000\nDemand Charges: Rs 5,000\nTotal Amount: Rs 25,000\nAddress: 123 Industrial Estate, Chennai, Tamil Nadu, India\nGSTIN: 33AAACT1234A1Z5';
  
  const largePrompt = normalPrompt + '\n\nAdditional context: This is a typical industrial electricity bill from Tamil Nadu Generation and Distribution Corporation (TANGEDCO) for a manufacturing facility in the Chennai industrial belt. The facility operates on a 50 KVA contract demand with a power factor of 0.92. The billing includes energy charges at Rs 6.00 per unit and demand charges at Rs 100 per KVA. The consumer is registered under GST with regular monthly filing. The meter is a smart meter with AMR capability. Previous months consumption was 2,300 units in July 2024 and 2,450 units in June 2024. The facility has a rooftop solar installation of 100 KW capacity with net metering arrangement.'.repeat(3);
  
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

  const tests = [
    { name: 'Small Prompt (100 tok)', userPrompt: smallPrompt, maxTokens: 1024, streaming: false },
    { name: 'Normal Prompt (1k tok)', userPrompt: normalPrompt, maxTokens: 4096, streaming: false },
    { name: 'Large Prompt (4k tok)', userPrompt: largePrompt, maxTokens: 8192, streaming: false },
    { name: 'Normal Prompt (streaming)', userPrompt: normalPrompt, maxTokens: 4096, streaming: true },
    { name: 'Normal Prompt (low maxTokens)', userPrompt: normalPrompt, maxTokens: 1024, streaming: false },
  ];
  
  const results: ShapeResult[] = [];
  
  for (const test of tests) {
    const result = await testShape(
      test.name,
      systemPrompt,
      test.userPrompt,
      test.maxTokens,
      test.streaming,
      5 // 5 requests per test
    );
    results.push(result);
    
    console.log(`\n--- ${test.name} ---`);
    console.log(`  Success: ${result.successful}/${result.totalRequests}`);
    console.log(`  Failed: ${result.failed}/${result.totalRequests}`);
    console.log(`  Avg Retries: ${result.avgRetries.toFixed(1)}`);
    console.log(`  Latency p50: ${result.p50}ms`);
    console.log(`  Latency p95: ${result.p95}ms`);
    
    await new Promise(resolve => setTimeout(resolve, 10000));
  }
  
  // Summary
  console.log('\n=== SHAPE TEST SUMMARY ===');
  console.log('Shape                    | Succ | Fail | AvgRetry | p50ms   | p95ms');
  console.log('-------------------------|------|------|----------|---------|--------');
  for (const r of results) {
    console.log(`${r.name.padEnd(24)} | ${r.successful.toString().padStart(4)} | ${r.failed.toString().padStart(4)} | ${r.avgRetries.toFixed(1).padStart(8)} | ${r.p50.toString().padStart(7)} | ${r.p95.toString().padStart(5)}`);
  }
  
  // Save
  const fs = await import('fs');
  const path = await import('path');
  const outPath = path.join(process.cwd(), 'src/services/ai/benchmark/reports', `provider-shape-test-${Date.now()}.json`);
  fs.writeFileSync(outPath, JSON.stringify({
    timestamp: new Date().toISOString(),
    results,
  }, null, 2));
  console.log(`\nResults saved to: ${outPath}`);
}

main().catch(console.error);