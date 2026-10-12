import 'dotenv/config';
import { aiModelGateway } from '../../services/ai/modelGateway.mts';
import { safeQuery as query } from '../../db/pool';
import { randomUUID } from 'crypto';

async function main() {
  console.log('[AI Live Test] Starting live AI inference test...\n');

  // Initialize gateway
  await aiModelGateway.initialize();

  // Check health
  const health = aiModelGateway.getHealthStatus();
  console.log('[AI Live Test] Provider health:');
  for (const h of health) {
    console.log(`  ${h.provider}/${h.model}: ${h.status} (latency: ${h.latencyMs || 'N/A'}ms)`);
  }

  const healthyProviders = health.filter(h => h.status === 'healthy');
  if (healthyProviders.length === 0) {
    console.log('\n[AI Live Test] LIVE_AI_TEST_SKIPPED');
    console.log('Reason: AI_PROVIDER_NOT_CONFIGURED');
    console.log('No healthy AI providers found. Set AI_PROVIDER, AI_BASE_URL, and AI_API_KEY environment variables.');
    process.exit(0);
  }

  // Test fixture: Indian electricity bill
  const fixture = `
TNEB Electricity Bill
Consumer No: 1234567890
Meter No: 9876543210
Billing Period: August 2024
Current Reading: 12500
Previous Reading: 10000
Consumption: 2,500 units
Contract Demand: 50 KVA
Energy Charges: Rs 15,000
Demand Charges: Rs 5,000
Total Amount: Rs 25,000
Address: 123 Industrial Estate, Chennai, Tamil Nadu, India
GSTIN: 33AAACT1234A1Z5
`;

  // Test fixture: Fuel invoice
  const fuelFixture = `
Indian Oil Corporation Ltd
Invoice No: INV-2024-001234
Date: 15/08/2024
Supplier: IOCL, Chennai Division
Product: Diesel HSD (High Speed Diesel)
Quantity: 2,400 L
Rate: Rs 88.50/L
Amount: Rs 2,12,400
GST: 18% (Rs 38,232)
Total: Rs 2,50,632
Delivery Location: Factory Gate, Ambattur, Chennai
GSTIN: 33AAACI1234B2Z6
`;

  // Test prompt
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

  const testCases = [
    { name: 'Electricity Bill', text: fixture, expectedType: 'ELECTRICITY_BILL' },
    { name: 'Fuel Invoice', text: fuelFixture, expectedType: 'FUEL_INVOICE' },
  ];

const TEST_ORG_ID = '00000000-0000-0000-0000-000000000001';
const TEST_USER_ID = '00000000-0000-0000-0000-000000000002';

let allPassed = true;

for (const testCase of testCases) {
    console.log(`\n[AI Live Test] Testing: ${testCase.name}`);
    console.log(`  Expected type: ${testCase.expectedType}`);

    try {
      const result = await aiModelGateway.generate(
        [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `Extract carbon activity data from this document:\n\n${testCase.text}` }
        ],
        {
          responseFormat: { type: 'json_object' },
          temperature: 0.1,
          maxTokens: 4096,
          routingDecision: 'llm',
          organizationId: TEST_ORG_ID,
          userId: TEST_USER_ID,
        }
      );

      console.log(`  Provider: ${result.provider}`);
      console.log(`  Latency: ${result.telemetry.latencyMs}ms`);
      console.log(`  Input tokens: ${result.telemetry.inputTokens}`);
      console.log(`  Output tokens: ${result.telemetry.outputTokens}`);

      if (result.parsed) {
        const output = result.parsed as any;
        console.log(`  Document type: ${output.documentClassification?.documentType} (conf: ${(output.documentClassification?.confidence * 100).toFixed(1)}%)`);
        console.log(`  Activities found: ${output.activities?.length || 0}`);
        console.log(`  Overall confidence: ${(output.confidence?.overall * 100).toFixed(1)}%`);
        console.log(`  Confidence band: ${output.confidence?.confidenceBand}`);

        // Verify document type
        if (output.documentClassification?.documentType === testCase.expectedType) {
          console.log(`  ✅ Document type matches expected`);
        } else {
          console.log(`  ❌ Document type mismatch: got ${output.documentClassification?.documentType}, expected ${testCase.expectedType}`);
          allPassed = false;
        }

        // Check for authoritative field violations
        const checkAuthoritative = (obj: any, path: string = '') => {
          const forbidden = ['emissionFactor', 'factorVersion', 'factorVersionId', 'canonicalCO2e', 'calculationHash', 'calculationStatus', 'inputHash', 'methodologyVersion', 'formulaVersion'];
          if (obj && typeof obj === 'object') {
            for (const key of Object.keys(obj)) {
              if (forbidden.includes(key)) {
                console.log(`  ❌ AUTHORITATIVE FIELD VIOLATION: ${path}.${key} = ${JSON.stringify(obj[key])}`);
                allPassed = false;
              }
              if (typeof obj[key] === 'object') {
                checkAuthoritative(obj[key], `${path}.${key}`);
              }
            }
          }
        };
        checkAuthoritative(output);

        // Verify evidence grounding
        for (const activity of output.activities || []) {
          for (const [fieldName, field] of Object.entries(activity.reconstructedActivity?.fields || {})) {
            if (field && typeof field === 'object' && field.source?.rawText) {
              // Good - has evidence
            } else if (field && typeof field === 'object' && field.value !== null && field.value !== undefined) {
              console.log(`  ⚠️  Field ${fieldName} has value but no evidence grounding`);
            }
          }
        }
      } else {
        console.log(`  ❌ Failed to parse JSON response`);
        console.log(`  Raw: ${result.content.substring(0, 200)}...`);
        allPassed = false;
      }

      // Record test result
      const testId = randomUUID();
      const testOrgId = '00000000-0000-0000-0000-000000000001';
      const testUserId = '00000000-0000-0000-0000-000000000002';
      await query(
        `INSERT INTO ai_model_invocations (id, organization_id, user_id, request_id, provider, model, model_version, prompt_version, schema_version, routing_decision, input_hash, output_hash, timestamp, latency_ms, input_tokens, output_tokens, temperature, status, error_code, fallback_used, fallback_from, estimated_cost_usd, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23)`,
        [
          testId,
          testOrgId,
          testUserId,
          result.telemetry.requestId || randomUUID(),
          result.provider,
          result.telemetry.model,
          result.telemetry.modelVersion || 'unknown',
          '1.0.0',
          '1.0.0',
          'llm',
          result.telemetry.inputHash,
          result.telemetry.outputHash,
          result.telemetry.timestamp,
          result.telemetry.latencyMs,
          result.telemetry.inputTokens || 0,
          result.telemetry.outputTokens || 0,
          0.1,
          'success',
          null,
          false,
          null,
          0.001,
          new Date().toISOString()
        ]
      );

    } catch (error) {
      console.log(`  ❌ Error: ${error instanceof Error ? error.message : String(error)}`);
      allPassed = false;
    }
  }

  console.log('\n' + '='.repeat(50));
  if (allPassed) {
    console.log('[AI Live Test] ✅ ALL TESTS PASSED');
    process.exit(0);
  } else {
    console.log('[AI Live Test] ❌ SOME TESTS FAILED');
    process.exit(1);
  }
}

main().catch(err => {
  console.error('[AI Live Test] Fatal error:', err);
  process.exit(1);
});