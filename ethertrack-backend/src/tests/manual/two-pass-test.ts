import 'dotenv/config';
import { aiModelGateway } from '../../services/ai/modelGateway.mts';
import { TwoPassExtractor, createTwoPassExtractor } from '../../services/ingestion/ai/twoPassExtractor';
import { classifyDocument } from '../../services/ingestion/ai/documentClassifier';

async function testTwoPassExtraction() {
  console.log('=== Two-Pass Extraction Test ===\n');
  
  await aiModelGateway.initialize();
  const health = aiModelGateway.getHealthStatus();
  const healthy = health.filter(h => h.status === 'healthy');
  if (healthy.length === 0) throw new Error('No healthy AI providers');
  console.log(`Provider: ${healthy[0].provider}/${healthy[0].model}\n`);

  const extractor = createTwoPassExtractor({
    enablePass1Discovery: true,
    enablePass2Extraction: true,
    enableValidation: true,
    enableRetry: true,
    maxRetries: 1,
    retryOnIncomplete: true,
  });

  // Test document with multiple activities
  const testDocument = `
ABC Energy Services Pvt Ltd
Invoice: INV-PUNE-2026-4821
Date: 14/08/2026
Facility: Pune Manufacturing Plant

Billing Period: 01/07/2026 - 31/07/2026

Electricity:
Consumption: 1,25,430 kWh
Contract Demand: 50 KVA
Energy Charges: Rs 15,000
Demand Charges: Rs 5,000
Total Amount: Rs 25,000
Address: 123 Industrial Estate, Pune, Maharashtra, India
GSTIN: 27AAACT1234A1Z5

Diesel:
Quantity: 2,450 L
Rate: Rs 88.50/L
Amount: Rs 2,12,400
Supplier: IOCL
GSTIN: 27ABCDE1234F1Z5
`;

  const classification = classifyDocument(testDocument, 'application/pdf', {
    hasText: true,
    fileName: 'invoice_pune_aug2026.pdf'
  });

  console.log(`Document classified as: ${classification.documentType} (${(classification.confidence * 100).toFixed(1)}%)`);
  console.log(`Extraction strategy: ${classification.extractionStrategy}\n`);

  const context = {
    organizationId: '00000000-0000-0000-0000-000000000001',
    userId: '00000000-0000-0000-0000-000000000002',
    facilityRegistry: [{ id: 'fac-pune-001', name: 'Pune Manufacturing Plant', location: 'Pune, Maharashtra, India' }],
    assetRegistry: [],
    emissionSourceRegistry: [],
    businessUnits: [],
    reportingPeriod: { periodId: 'period-2026-07', startDate: '2026-07-01', endDate: '2026-07-31' },
    defaultScope: 2,
    defaultMethodology: 'GHG_PROTOCOL_CORPORATE',
    defaultQualityTier: 'ESTIMATED',
  };

  console.log('Running two-pass extraction...\n');
  const startTime = Date.now();
  
  const result = await extractor.extract(testDocument, classification, context);
  
  const totalTime = Date.now() - startTime;
  
  console.log('=== RESULTS ===\n');
  console.log(`Total time: ${totalTime}ms`);
  console.log(`Pass 1 time: ${result.metadata.pass1LatencyMs}ms`);
  console.log(`Pass 2 time: ${result.metadata.pass2LatencyMs}ms`);
  console.log(`Retry count: ${result.metadata.retryCount}`);
  console.log(`Total tokens: ${result.metadata.totalTokens}\n`);

  console.log('--- Pass 1: Activity Discovery ---');
  console.log(`Candidates found: ${result.pass1.activities.length}`);
  for (const c of result.pass1.activities) {
    console.log(`  ${c.candidateId}: ${c.activityHint} (conf: ${(c.confidence * 100).toFixed(1)}%)`);
    console.log(`    Evidence: "${c.evidence.text.substring(0, 100)}..."`);
    console.log(`    Pages: ${c.pageNumbers.join(', ')}`);
    console.log(`    Requires extraction: ${c.requiresExtraction}`);
  }
  console.log(`Warnings: ${result.pass1.warnings.join(', ') || 'none'}\n`);

  console.log('--- Pass 2: Per-Activity Extraction ---');
  console.log(`Activities extracted: ${result.pass2.length}`);
  for (const e of result.pass2) {
    console.log(`  ${e.candidateId}: ${e.activityType}`);
    console.log(`    Quantity: ${e.quantity.value} ${e.quantity.unit} (conf: ${(e.quantity.confidence * 100).toFixed(1)}%)`);
    console.log(`    Unit: ${e.unit.value} (conf: ${(e.unit.confidence * 100).toFixed(1)}%)`);
    console.log(`    Date: ${e.activityDate?.value || 'null'} (conf: ${e.activityDate?.confidence || 0})`);
    console.log(`    Supplier: ${e.supplier?.value || 'null'} (conf: ${e.supplier?.confidence || 0})`);
    console.log(`    Facility: ${e.facility?.value || 'null'} (conf: ${e.facility?.confidence || 0})`);
    console.log(`    Scope: ${e.scope?.value || 'null'} (conf: ${e.scope?.confidence || 0})`);
    console.log(`    Category: ${e.category?.value || 'null'} (conf: ${e.category?.confidence || 0})`);
    console.log(`    Extraction confidence: ${(e.extractionConfidence * 100).toFixed(1)}%`);
    console.log(`    Evidence spans: ${e.evidenceSpans.length}`);
    for (const span of e.evidenceSpans) {
      console.log(`      ${span.field}: "${span.text.substring(0, 80)}..."`);
    }
    console.log(`    Warnings: ${e.warnings.join(', ') || 'none'}`);
  }
  console.log('');

  console.log('--- Validation ---');
  console.log(`Complete: ${result.validation.isComplete}`);
  console.log(`Recommendation: ${result.validation.recommendation}`);
  console.log(`Missing candidates: ${result.validation.missingCandidates.length}`);
  console.log(`Orphaned extractions: ${result.validation.orphanedExtractions.length}`);
  console.log(`Duplicates: ${result.validation.duplicates.length}`);
  console.log(`Contradictions: ${result.validation.contradictions.length}`);
  console.log(`Critical fields missing: ${result.validation.criticalFieldsMissing.length}`);
  console.log('Field coverage:');
  for (const [field, coverage] of Object.entries(result.validation.fieldCoverage)) {
    console.log(`  ${field}: ${(coverage * 100).toFixed(1)}%`);
  }
  console.log('');

  console.log('--- Evidence Validation ---');
  console.log(`All grounded: ${result.evidenceValidation.isValid}`);
  console.log(`Unsupported fields: ${result.evidenceValidation.unsupportedFields.length}`);
  for (const uf of result.evidenceValidation.unsupportedFields) {
    console.log(`  ${uf.candidateId}.${uf.field}: ${uf.reason}`);
  }
  console.log('');

  console.log('--- Contradictions ---');
  console.log(`Total: ${result.contradictions.length}`);
  for (const c of result.contradictions) {
    console.log(`  ${c.candidateId}.${c.field}: ${c.values.length} different values (${c.severity})`);
    for (const v of c.values) {
      console.log(`    ${v.candidateId}: ${JSON.stringify(v.value)} (evidence: "${v.evidence.substring(0, 60)}...")`);
    }
  }
  console.log('');

  console.log('--- Final Activities ---');
  console.log(`Count: ${result.finalActivities.length}`);
  for (const a of result.finalActivities) {
    console.log(`  ${a.activityId}: ${a.classification.activityType} (${(a.confidence.overall * 100).toFixed(1)}%)`);
    console.log(`    Qty: ${a.reconstructedActivity.fields.quantity?.value} ${a.reconstructedActivity.fields.unit?.value}`);
    console.log(`    Scope: ${a.classification.scope}, Category: ${a.classification.category}`);
    console.log(`    Ready for calc: ${a.reconstructedActivity.readyForCalculation}`);
  }
  console.log('');

  // Quality assessment
  console.log('=== QUALITY ASSESSMENT ===');
  const expectedActivities = 2; // electricity + diesel
  const extractedActivities = result.finalActivities.length;
  const activityRecall = extractedActivities / expectedActivities;
  console.log(`Activity Recall: ${(activityRecall * 100).toFixed(1)}% (${extractedActivities}/${expectedActivities})`);
  
  const correctActivities = result.finalActivities.filter(a => 
    ['GRID_ELECTRICITY', 'DIESEL_COMBUSTION'].includes(a.classification.activityType)
  ).length;
  const activityPrecision = extractedActivities > 0 ? correctActivities / extractedActivities : 0;
  console.log(`Activity Precision: ${(activityPrecision * 100).toFixed(1)}% (${correctActivities}/${extractedActivities})`);
  
  const fieldsCorrect = result.finalActivities.reduce((sum, a) => {
    const fields = a.reconstructedActivity.fields;
    let correct = 0;
    if (fields.activityType?.value && ['GRID_ELECTRICITY', 'DIESEL_COMBUSTION'].includes(fields.activityType.value)) correct++;
    if (fields.quantity?.value && fields.quantity.value > 0) correct++;
    if (fields.unit?.value) correct++;
    if (fields.activityDate?.value) correct++;
    if (fields.supplier?.value) correct++;
    if (fields.scope?.value) correct++;
    return sum + correct;
  }, 0);
  const totalFields = result.finalActivities.length * 6;
  console.log(`Field Accuracy: ${((fieldsCorrect / totalFields) * 100).toFixed(1)}% (${fieldsCorrect}/${totalFields})`);

  console.log('\n✅ Two-pass extraction test completed');
}

testTwoPassExtraction().catch(err => {
  console.error('Test failed:', err);
  process.exit(1);
});