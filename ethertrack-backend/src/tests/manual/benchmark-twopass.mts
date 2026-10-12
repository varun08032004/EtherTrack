import 'dotenv/config';
import { aiModelGateway } from '../../services/ai/modelGateway.mts';
import { createOrchestrator } from '../../services/ingestion/ai/extractionOrchestrator.ts';
import { EXAMPLES_BY_SPLIT } from '../../services/ai/benchmark/data/gold/gold-dataset-v2.ts';
import type { AIExtractionContext, AIDocumentJob } from '../../services/ingestion/ai/types.ts';

function buildDocText(example: any): string {
  const parts: string[] = [];
  if (example.document.rawText) parts.push(example.document.rawText);
  if (example.document.tables) {
    for (const table of example.document.tables) {
      if (table.headers && table.rows) {
        parts.push('TABLE: ' + table.headers.join(' | '));
        for (const row of table.rows) {
          parts.push(row.join(' | '));
        }
      }
    }
  }
  return parts.join('\n\n');
}

async function runTwoPassBenchmark() {
  console.log('=== Two-Pass Pipeline Benchmark ===\n');
  
  await aiModelGateway.initialize();
  const health = aiModelGateway.getHealthStatus();
  const healthy = health.filter(h => h.status === 'healthy');
  if (healthy.length === 0) throw new Error('No healthy AI providers');
  console.log(`Provider: ${healthy[0].provider}/${healthy[0].model}\n`);

  const orchestrator = createOrchestrator({
    enableSemanticExtraction: true,
    enableReconstruction: true,
    enableClassification: true,
    enableAnomalyDetection: true,
    enableDuplicateDetection: true,
  });

  // Test only first 2 test examples
  const testExamples = EXAMPLES_BY_SPLIT.test.slice(0, 2);
  console.log(`Testing ${testExamples.length} examples from test split\n`);

  for (const example of testExamples) {
    console.log(`\n--- Testing: ${example.id} (${example.document.documentType}) ---`);
    
    const docText = buildDocText(example);
    
    const context: AIExtractionContext = {
      organizationId: 'org-benchmark',
      userId: 'user-benchmark',
      tenantId: 'tenant-benchmark',
      documentId: example.id,
      previousExtractions: [],
      semanticMappings: [],
      facilityRegistry: [],
      supplierRegistry: [],
    };

    const job: AIDocumentJob = {
      documentId: example.id,
      fileName: `${example.id}.txt`,
      mimeType: 'text/plain',
      fileSize: docText.length,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
    };

    const startTime = Date.now();
    try {
      const result = await orchestrator.processDocument(job, docText, 'text/plain', context);
      const latencyMs = Date.now() - startTime;

      console.log(`  Doc Type: ${result.documentClassification.documentType} ${result.documentClassification.documentType === example.document.documentType ? '✅' : '❌'} (expected: ${example.document.documentType})`);
      
      const expectedActivities = example.document.activities || [];
      const extractedActivities = result.activities || [];
      
      console.log(`  Activities: ${extractedActivities.length} extracted, ${expectedActivities.length} expected`);
      
      // Simple activity matching
      let matched = 0;
      for (const exp of expectedActivities) {
        const match = extractedActivities.find(e => 
          e.classification.activityType === exp.activityType
        );
        if (match) matched++;
      }
      
      console.log(`  Matched: ${matched}/${expectedActivities.length}`);
      
      // Check freight specifically
      if (example.id === 'gold-freight-002') {
        const freight = extractedActivities.find(a => a.classification.activityType === 'UPSTREAM_TRANSPORT');
        if (freight) {
          console.log(`  Freight activity: UPSTREAM_TRANSPORT ✅`);
          console.log(`    Quantity: ${freight.reconstructedActivity.fields.quantity?.value}`);
          console.log(`    Unit: ${freight.reconstructedActivity.fields.unit?.value}`);
        } else {
          console.log(`  Freight activity: MISSING ❌`);
          for (const a of extractedActivities) {
            console.log(`    Found: ${a.classification.activityType} (qty: ${a.reconstructedActivity.fields.quantity?.value}, unit: ${a.reconstructedActivity.fields.unit?.value})`);
          }
        }
      }
      
    } catch (error) {
      console.log(`  ERROR: ${error}`);
    }
  }
}

runTwoPassBenchmark().catch(console.error);