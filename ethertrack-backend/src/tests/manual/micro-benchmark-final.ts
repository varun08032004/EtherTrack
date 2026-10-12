import 'dotenv/config';
import { aiModelGateway } from '../../services/ai/modelGateway.mts';
import { TwoPassExtractor, createTwoPassExtractor } from '../../services/ingestion/ai/twoPassExtractor';
import { classifyDocumentML } from '../../services/ingestion/ai/mlDocumentClassifier';
import { ActivityNormalizationEngine } from '../../services/activityNormalizationService';
import { FactorResolutionService } from '../../services/factorResolutionService';
import { CalculationEngine } from '../../services/calculationEngine/CalculationEngine';
import { EXAMPLES_BY_SPLIT } from '../../services/ai/benchmark/data/gold/gold-dataset-v3';

process.env.AI_MOCK_PROVIDER = 'false';

const SELECTED_EXAMPLES = [
  'gold-electricity-005',  // easy, MWh -> kWh
  'gold-electricity-017',  // expert, kWh
  'gold-diesel-069',       // medium, KL -> L
  'gold-petrol-117',       // hard, L
  'gold-lpg-171',          // easy, kg
  'gold-png-249',          // hard, SCM
  'gold-freight-287',      // easy, shipment
  'gold-travel-337',       // easy, km
  'gold-waste-401',        // easy, L
  'gold-refrigerant-457',  // medium, kg
];

const UNIT_FACTORS: Record<string, number> = {
  'kWh': 1, 'MWh': 1000, 'GWh': 1000000,
  'L': 1, 'kL': 1000, 'KL': 1000, 'mL': 0.001,
  'kg': 1, 'tonne': 1000, 't': 1000,
  'km': 1, 'm': 0.001,
  'shipment': 1, 'SCM': 1, 'Nm3': 1,
  'units': 1, 'unit': 1,
};

function normalizeQty(qty: number, unit: string): { qty: number; unit: string } {
  const factor = UNIT_FACTORS[unit] || UNIT_FACTORS[unit.toLowerCase()] || 1;
  return { qty: qty * factor, unit: 'base' };
}

async function buildText(ex: any) {
  const parts = [];
  if (ex.document.supplier) parts.push('Supplier: ' + ex.document.supplier);
  if (ex.document.invoiceNumber) parts.push('Invoice: ' + ex.document.invoiceNumber);
  if (ex.document.documentDate) parts.push('Date: ' + ex.document.documentDate);
  if (ex.document.facility) parts.push('Facility: ' + ex.document.facility);
  if (ex.document.billingPeriodStart && ex.document.billingPeriodEnd) {
    parts.push('Billing Period: ' + ex.document.billingPeriodStart + ' - ' + ex.document.billingPeriodEnd);
  }
  for (const act of ex.activities) parts.push(act.rawText);
  if (ex.document.totalAmount) parts.push('Total: ' + ex.document.totalAmount);
  if (ex.document.hasGST) parts.push('GST');
  return parts.join('\n');
}

async function main() {
  console.log('================================================');
  console.log('5.7S.2 Real NVIDIA Micro-Benchmark (10 docs)');
  console.log('================================================\n');
  
  await aiModelGateway.initialize();
  
  const twoPassExtractor = createTwoPassExtractor({
    enablePass1Discovery: true, enablePass2Extraction: true,
    enableValidation: true, enableRetry: true, maxRetries: 1, retryOnIncomplete: true,
  });
  
  const normalizationEngine = new ActivityNormalizationEngine();
  await normalizationEngine.initialize();
  const factorService = new FactorResolutionService();
  const calculationEngine = new CalculationEngine();
  await calculationEngine.initialize();
  
  const testExamples = EXAMPLES_BY_SPLIT.test;
  const records: any[] = [];
  
  for (let i = 0; i < SELECTED_EXAMPLES.length; i++) {
    const exampleId = SELECTED_EXAMPLES[i];
    console.log(`\n[${i+1}/10] ${exampleId}...`);
    
    const example = testExamples.find(e => e.id === exampleId);
    if (!example) { console.log('  ❌ Not found'); continue; }
    
    const documentText = await buildText(example);
    const forensic: any = {
      documentId: exampleId, documentTypeExpected: example.document.documentType,
      documentTypePredicted: '', documentClassificationConfidence: 0,
      rawProviderStatus: '', providerName: '', modelName: '',
      attemptCount: 0, retryCount: 0, providerError: null,
      firstWrongStage: null, rootCause: null,
      expected: { activities: example.activities.map(a => ({ type: a.canonicalActivity, qty: a.canonicalQuantity, unit: a.canonicalUnit })) },
      actual: { activities: [] }, latencies: {}
    };
    
    const context = { organizationId: '00000000-0000-0000-0000-000000000001', userId: '00000000-0000-0000-0000-000000000002' };
    
    try {
      const classification = await classifyDocumentML(documentText, 'text/plain', { hasText: true });
      forensic.documentTypePredicted = classification.documentType;
      forensic.documentClassificationConfidence = classification.confidence;
      console.log(`  Doc: ${classification.documentType} (${classification.confidence.toFixed(2)})`);
      
      if (classification.documentType !== example.document.documentType) {
        forensic.firstWrongStage = 'DOCUMENT_CLASSIFICATION';
        forensic.rootCause = `Doc type mismatch: ${classification.documentType} vs ${example.document.documentType}`;
      }
      
      const twoPassExtractor = createTwoPassExtractor({
        enablePass1Discovery: true, enablePass2Extraction: true,
        enableValidation: true, enableRetry: true, maxRetries: 1, retryOnIncomplete: true,
      });
      
      const result = await twoPassExtractor.extract(documentText, classification, context);
      forensic.rawProviderStatus = 'SUCCESS';
      forensic.providerName = 'nvidia';
      forensic.parsedPass1Candidates = result.pass1.activities.length;
      forensic.parsedPass2Activities = result.pass2.length;
      
      if (result.finalActivities.length === 0 && example.activities.length > 0) {
        forensic.firstWrongStage = 'MODEL_EXTRACTION_FAILURE';
        forensic.rootCause = 'No activities extracted';
      }
      
      forensic.actual.activities = result.finalActivities.map((a: any) => ({
        type: a.classification.activityType,
        qty: a.reconstructedActivity.fields.quantity?.value,
        unit: a.reconstructedActivity.fields.unit?.value,
      }));
      
      // Match with unit normalization
      let matched = 0;
      for (const expected of example.activities) {
        for (const actual of forensic.actual.activities) {
          if (actual.type === expected.canonicalActivity) {
            const expNorm = normalizeQty(expected.canonicalQuantity, expected.canonicalUnit);
            const actNorm = normalizeQty(actual.qty || 0, actual.unit || '');
            const diff = expected.canonicalQuantity > 0 ? Math.abs(actNorm.qty - expNorm.qty) / expNorm.qty : 0;
            if (diff <= 0.02) { matched++; break; }
            else {
              forensic.firstWrongStage = 'MODEL_EXTRACTION_FAILURE';
              forensic.rootCause = `Qty mismatch ${expected.canonicalActivity}: exp ${expected.canonicalQuantity} ${expected.canonicalUnit} (norm ${expNorm.qty}), got ${actual.qty} ${actual.unit} (norm ${actNorm.qty})`;
            }
          }
        }
      }
      
      if (!forensic.firstWrongStage) {
        forensic.firstWrongStage = 'PASS';
      }
      
      console.log(`  Activities: ${result.finalActivities.length} extracted, ${matched}/${example.activities.length} matched`);
      for (const act of result.finalActivities) {
        console.log(`    - ${act.classification.activityType} qty=${act.reconstructedActivity.fields.quantity?.value} ${act.reconstructedActivity.fields.unit?.value}`);
      }
      
    } catch (e) {
      console.log(`  ❌ Error: ${e.message}`);
      forensic.firstWrongStage = 'PROVIDER_FAILURE';
      forensic.rootCause = e.message;
    }
    
    records.push({ ...forensic, documentId: SELECTED_EXAMPLES[i] });
    await new Promise(r => setTimeout(r, 2000));
  }
  
  // Report
  console.log('\n================================================');
  console.log('REPORT');
  console.log('================================================');
  
  const total = records.length;
  const passCount = records.filter(r => r.firstWrongStage === 'PASS').length;
  const providerFailures = records.filter(r => r.firstWrongStage === 'PROVIDER_FAILURE').length;
  const modelExtractionFailures = records.filter(r => r.firstWrongStage === 'MODEL_EXTRACTION_FAILURE').length;
  const classificationFailures = records.filter(r => r.firstWrongStage === 'DOCUMENT_CLASSIFICATION').length;
  
  console.log(`\nTotal: ${total}, PASS: ${passCount}, PROVIDER_FAILURE: ${providerFailures}, MODEL_EXTRACTION: ${modelExtractionFailures}, CLASS: ${classificationFailures}`);
  
  const classCorrect = records.filter(r => r.documentTypePredicted === r.documentTypeExpected).length;
  console.log(`Doc Classification: ${classCorrect}/${total} (${(classCorrect/records.length*100).toFixed(1)}%)`);
  
  let totalExpected = 0, totalMatched = 0;
  for (const r of records) {
    totalExpected += r.expected.activities.length;
    for (const exp of r.expected.activities) {
      if (r.actual.activities.some((a: any) => a.type === exp.type)) totalMatched++;
    }
  }
  console.log(`Activity Recall: ${totalMatched}/${totalExpected} (${(totalMatched/totalExpected*100).toFixed(1)}%)`);
  
  console.log('\nFirst Wrong Stage:');
  const stages = ['PASS', 'PROVIDER_FAILURE', 'MODEL_EXTRACTION_FAILURE', 'DOCUMENT_CLASSIFICATION'];
  for (const s of stages) {
    const c = records.filter(r => r.firstWrongStage === s).length;
    console.log(`  ${s}: ${c} (${(c/total*100).toFixed(1)}%)`);
  }
  
  const primary = ['PROVIDER_FAILURE', 'MODEL_EXTRACTION_FAILURE', 'DOCUMENT_CLASSIFICATION'].sort((a,b) => 
    records.filter(r => r.firstWrongStage === b).length - records.filter(r => r.firstWrongStage === a).length
  )[0];
  console.log(`\nPrimary Root Cause: ${primary}`);
  console.log(`Production Decision: ${providerFailures > 3 ? 'BLOCKED' : (passCount === 10 ? 'PRODUCTION_CANDIDATE' : 'NOT_PRODUCTION_CANDIDATE')}`);
  console.log(`Next Action: ${providerFailures > 3 ? 'Secondary provider failover' : 'Run 56-test Gold v3 → full 274'}`);
}

main().catch(e => { console.error('Fatal:', e.message); console.error(e.stack); });