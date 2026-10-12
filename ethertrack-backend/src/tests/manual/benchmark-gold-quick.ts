import 'dotenv/config';
import { aiModelGateway } from '../../services/ai/modelGateway.mts';
import { EXAMPLES_BY_SPLIT } from '../../services/ai/benchmark/data/gold/gold-dataset-v2';

interface QuickResult {
  exampleId: string;
  docTypeCorrect: boolean;
  predDocType: string;
  activitiesExtracted: number;
  activitiesExpected: number;
  activitiesMatched: number;
  fieldAccuracy: Record<string, boolean>;
  latencyMs: number;
  tokens: number;
  costUsd: number;
}

async function runQuickBenchmark() {
  console.log('=== Quick Carbon AI Benchmark ===\n');
  
  await aiModelGateway.initialize();
  const health = aiModelGateway.getHealthStatus();
  const healthy = health.filter(h => h.status === 'healthy');
  if (healthy.length === 0) throw new Error('No healthy AI providers');
  console.log(`Provider: ${healthy[0].provider}/${healthy[0].model}\n`);

  // Run only first 2 test examples to avoid timeout
  const testExamples = EXAMPLES_BY_SPLIT.test.slice(0, 2);
  console.log(`Testing ${testExamples.length} examples from test split\n`);

  const results: QuickResult[] = [];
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
          "supplier": {"value": "MSEDCL", "confidence": 0.0-1.0, "source": {"rawText": "MSEDCL", "extractionMethod": "AI"}, "extractionMethod": "AI", "normalized": false}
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

  for (const example of testExamples) {
    console.log(`\n--- Testing: ${example.id} (${example.document.documentType}) ---`);
    
    // Build document text
    const docText = buildDocText(example);
    
    const startTime = Date.now();
    try {
      const result = await aiModelGateway.generate(
        [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: `Extract carbon activity data from this document:\n\n${docText}` }
        ],
        {
          responseFormat: { type: 'json_object' },
          temperature: 0.1,
          maxTokens: 4096,
          routingDecision: 'llm',
          organizationId: '00000000-0000-0000-0000-000000000001',
          userId: '00000000-0000-0000-0000-000000000002',
        }
      );

      const latencyMs = Date.now() - startTime;
      const tokens = (result.telemetry.inputTokens || 0) + (result.telemetry.outputTokens || 0);
      
      // Parse output
      const output = result.parsed as any;
      if (!output) {
        console.log(`  ❌ Failed to parse JSON`);
        results.push({ exampleId: example.id, docTypeCorrect: false, predDocType: 'PARSE_ERROR', activitiesExtracted: 0, activitiesExpected: example.activities.length, activitiesMatched: 0, fieldAccuracy: {}, latencyMs, tokens, costUsd: 0 });
        continue;
      }

      const predDocType = output.documentClassification?.documentType || 'UNKNOWN';
      const docTypeCorrect = predDocType === example.document.documentType;
      
      const predActivities = output.activities || [];
      const fieldAccuracy = evaluateFields(example.activities[0], predActivities[0]);
      
      console.log(`  Doc Type: ${predDocType} ${docTypeCorrect ? '✅' : '❌'} (expected: ${example.document.documentType})`);
      console.log(`  Activities: ${predActivities.length} extracted, ${example.activities.length} expected`);
      console.log(`  Latency: ${latencyMs}ms, Tokens: ${tokens}`);
      console.log(`  Fields: ${Object.entries(fieldAccuracy).map(([k,v]) => `${k}=${v?'✅':'❌'}`).join(', ')}`);

      results.push({
        exampleId: example.id,
        docTypeCorrect,
        predDocType,
        activitiesExtracted: predActivities.length,
        activitiesExpected: example.activities.length,
        activitiesMatched: predActivities.length > 0 && predActivities[0].classification?.activityType === example.activities[0].canonicalActivity ? 1 : 0,
        fieldAccuracy,
        latencyMs,
        tokens,
        costUsd: tokens * 0.000001, // rough estimate
      });

    } catch (error) {
      console.log(`  ❌ Error: ${error instanceof Error ? error.message : String(error)}`);
      results.push({ exampleId: example.id, docTypeCorrect: false, predDocType: 'ERROR', activitiesExtracted: 0, activitiesExpected: example.activities.length, activitiesMatched: 0, fieldAccuracy: {}, latencyMs: Date.now() - startTime, tokens: 0, costUsd: 0 });
    }
  }

  // Summary
  console.log('\n' + '='.repeat(60));
  console.log('QUICK BENCHMARK SUMMARY');
  console.log('='.repeat(60));
  
  const totalLatency = results.reduce((sum, r) => sum + r.latencyMs, 0);
  const totalTokens = results.reduce((sum, r) => sum + r.tokens, 0);
  const docTypeAcc = results.filter(r => r.docTypeCorrect).length / results.length;
  const activityRecall = results.reduce((sum, r) => sum + r.activitiesMatched, 0) / results.reduce((sum, r) => sum + r.activitiesExpected, 0);
  
  console.log(`Examples tested: ${results.length}`);
  console.log(`Document Type Accuracy: ${(docTypeAcc * 100).toFixed(1)}%`);
  console.log(`Activity Recall: ${(activityRecall * 100).toFixed(1)}%`);
  console.log(`Avg Latency: ${(totalLatency / results.length).toFixed(0)}ms`);
  console.log(`Total Tokens: ${totalTokens}`);
  
  const fieldNames = ['activity', 'quantity', 'unit', 'date', 'supplier', 'scope', 'category', 'facility'];
  for (const field of fieldNames) {
    const correct = results.filter(r => r.fieldAccuracy[field]).length;
    console.log(`  ${field}: ${correct}/${results.length} = ${results.length > 0 ? (correct/results.length*100).toFixed(1) : 0}%`);
  }

  return results;
}

function buildDocText(example: any): string {
  const lines: string[] = [];
  lines.push(example.document.supplier || 'Unknown Supplier');
  if (example.document.invoiceNumber) lines.push(`Invoice: ${example.document.invoiceNumber}`);
  if (example.document.documentDate) lines.push(`Date: ${formatDate(example.document.documentDate)}`);
  if (example.document.facility) lines.push(`Facility: ${example.document.facility}`);
  if (example.document.billingPeriodStart && example.document.billingPeriodEnd) {
    lines.push(`Billing Period: ${formatDate(example.document.billingPeriodStart)} - ${formatDate(example.document.billingPeriodEnd)}`);
  }
  lines.push('');
  for (const act of example.activities) {
    lines.push(act.rawText);
    lines.push('');
  }
  if (example.document.totalAmount) lines.push(`Total Amount: ${formatCurrency(example.document.totalAmount)}`);
  return lines.join('\n');
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/${d.getFullYear()}`;
}

function formatCurrency(amount: number): string {
  if (amount >= 100000) return `Rs ${(amount/100000).toFixed(2)} lakh`;
  if (amount >= 1000) return `Rs ${(amount/1000).toFixed(1)} thousand`;
  return `Rs ${amount}`;
}

function evaluateFields(gold: any, pred: any): Record<string, boolean> {
  if (!pred) return { activity: false, quantity: false, unit: false, date: false, supplier: false, scope: false, category: false, facility: false };
  
  const predFields = pred.reconstructedActivity?.fields || {};
  
  return {
    activity: (predFields.activityType?.value || pred.classification?.activityType) === gold.canonicalActivity,
    quantity: quantityMatch(predFields.quantity?.value, gold.canonicalQuantity),
    unit: unitMatch(predFields.unit?.value, gold.canonicalUnit),
    date: dateMatch(predFields.activityDate?.value, gold.activityDate),
    supplier: stringMatch(predFields.supplier?.value, gold.supplier),
    facility: stringMatch(predFields.city?.value || predFields.region?.value, gold.facility),
    scope: (predFields.scope?.value || pred.classification?.scope) === gold.scope,
    category: stringMatch(predFields.category?.value || pred.classification?.category, gold.scopeCategory),
  };
}

function quantityMatch(pred: any, gold: number): boolean {
  if (pred === null || pred === undefined) return false;
  const predNum = typeof pred === 'string' ? parseFloat(pred.replace(/,/g, '')) : Number(pred);
  if (isNaN(predNum)) return false;
  return Math.abs(predNum - gold) / Math.max(1, Math.abs(gold)) < 0.01;
}

function unitMatch(pred: any, gold: string): boolean {
  if (!pred) return false;
  const predStr = String(pred).toLowerCase().trim();
  const goldStr = gold.toLowerCase().trim();
  const canonical: Record<string, string[]> = {
    'kwh': ['kwh', 'units', 'unit'],
    'mwh': ['mwh'],
    'l': ['l', 'litre', 'litres', 'liter', 'liters'],
    'kl': ['kl', 'kiloliter', 'kilolitre'],
    'scm': ['scm', 'standard cubic meter'],
    'kg': ['kg', 'kilogram'],
    'tonne': ['tonne', 'mt', 'metric ton'],
    'km': ['km', 'kilometer', 'kilometre'],
    'tkm': ['tkm', 'tonne-km', 'tonne-kilometer'],
    'pkm': ['pkm', 'passenger-km', 'passenger-kilometer'],
    'shipment': ['shipment', 'shipments'],
  };
  for (const [canon, variants] of Object.entries(canonical)) {
    if (variants.includes(goldStr) && variants.includes(predStr)) return true;
  }
  return predStr === goldStr;
}

function dateMatch(pred: any, gold: string | null): boolean {
  if (!gold) return !pred;
  if (!pred) return false;
  return String(pred).split('T')[0] === gold;
}

function stringMatch(pred: any, gold: string | null): boolean {
  if (!gold) return !pred;
  if (!pred) return false;
  return String(pred).toLowerCase().includes(String(gold).toLowerCase()) ||
         String(gold).toLowerCase().includes(String(pred).toLowerCase());
}

runQuickBenchmark().catch(err => {
  console.error('Failed:', err);
  process.exit(1);
});