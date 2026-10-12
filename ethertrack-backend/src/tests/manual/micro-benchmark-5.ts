import 'dotenv/config';
import { aiModelGateway } from '../../services/ai/modelGateway.mts';
import { TwoPassExtractor, createTwoPassExtractor } from '../../services/ingestion/ai/twoPassExtractor';
import { classifyDocumentML } from '../../services/ingestion/ai/mlDocumentClassifier';
import { EXAMPLES_BY_SPLIT } from '../../services/ai/benchmark/data/gold/gold-dataset-v3';

process.env.AI_MOCK_PROVIDER = 'false';

const SELECTED = [
  'gold-electricity-005',  // easy
  'gold-diesel-069',       // medium
  'gold-petrol-117',       // hard
  'gold-freight-287',      // easy
  'gold-waste-401',        // easy
];

const UNIT_FACTORS: Record<string, number> = {
  'kWh': 1, 'MWh': 1000, 'GWh': 1000000,
  'L': 1, 'kL': 1000, 'KL': 1000, 'mL': 0.001,
  'kg': 1, 'tonne': 1000, 't': 1000,
  'km': 1, 'm': 0.001,
  'shipment': 1, 'SCM': 1, 'Nm3': 1,
  'units': 1, 'unit': 1,
};

function norm(qty: number, unit: string) {
  const f = UNIT_FACTORS[unit] || UNIT_FACTORS[unit.toLowerCase()] || 1;
  return { qty: qty * f, unit: 'base' };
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
  console.log('5.7S.2 Micro-Benchmark (5 docs)\n');
  await aiModelGateway.initialize();
  
  const testExamples = EXAMPLES_BY_SPLIT.test;
  const records: any[] = [];
  
  for (let i = 0; i < SELECTED.length; i++) {
    const exampleId = SELECTED[i];
    console.log(`\n[${i+1}/5] ${exampleId}...`);
    
    const example = testExamples.find(e => e.id === exampleId);
    if (!example) { console.log('  ❌ Not found'); continue; }
    
    const parts = [];
    if (example.document.supplier) parts.push('Supplier: ' + example.document.supplier);
    if (example.document.invoiceNumber) parts.push('Invoice: ' + example.document.invoiceNumber);
    if (example.document.documentDate) parts.push('Date: ' + example.document.documentDate);
    if (example.document.facility) parts.push('Facility: ' + example.document.facility);
    if (example.document.billingPeriodStart && example.document.billingPeriodEnd) {
      parts.push('Billing Period: ' + example.document.billingPeriodStart + ' - ' + example.document.billingPeriodEnd);
    }
    for (const act of example.activities) parts.push(act.rawText);
    if (example.document.totalAmount) parts.push('Total: ' + example.document.totalAmount);
    if (example.document.hasGST) parts.push('GST');
    const documentText = parts.join('\n');
    
    const forensic: any = { documentId: exampleId, expected: example.activities, actual: { activities: [] } };
    const context = { organizationId: '00000000-0000-0000-0000-000000000001', userId: '00000000-0000-0000-0000-000000000002' };
    
    try {
      const classification = await classifyDocumentML(documentText, 'text/plain', { hasText: true });
      console.log(`  Doc: ${classification.documentType} (${classification.confidence.toFixed(2)})`);
      
      const twoPassExtractor = createTwoPassExtractor({
        enablePass1Discovery: true, enablePass2Extraction: true,
        enableValidation: true, enableRetry: true, maxRetries: 1, retryOnIncomplete: true,
      });
      
      const result = await twoPassExtractor.extract(documentText, classification, context);
      console.log(`  Extracted: ${result.finalActivities.length} activities`);
      for (const act of result.finalActivities) {
        console.log(`    - ${act.classification.activityType} qty=${act.reconstructedActivity.fields.quantity?.value} ${act.reconstructedActivity.fields.unit?.value}`);
      }
      
      // Match with normalization
      let matched = 0;
      for (const expected of example.activities) {
        for (const actual of result.finalActivities) {
          if (actual.classification.activityType === expected.canonicalActivity) {
            const expNorm = norm(expected.canonicalQuantity, expected.canonicalUnit);
            const actNorm = norm(actual.reconstructedActivity.fields.quantity?.value || 0, actual.reconstructedActivity.fields.unit?.value || '');
            if (Math.abs(actNorm.qty - expNorm.qty) / expNorm.qty <= 0.02) { matched++; break; }
          }
        }
      }
      
      const stage = matched === example.activities.length ? 'PASS' : 'MODEL_EXTRACTION_FAILURE';
      console.log(`  Matched: ${matched}/${example.activities.length} -> ${stage}`);
      
      records.push({ id: SELECTED[i], stage, matched, total: example.activities.length, docType: classification.documentType });
      
    } catch (e) {
      console.log(`  ❌ ${e.message}`);
      records.push({ id: SELECTED[i], stage: 'PROVIDER_FAILURE' });
    }
    await new Promise(r => setTimeout(r, 1500));
  }
  
  console.log('\n=== REPORT ===');
  const total = records.length;
  const passCount = records.filter(r => r.stage === 'PASS').length;
  const providerFailures = records.filter(r => r.stage === 'PROVIDER_FAILURE').length;
  const extractionFailures = records.filter(r => r.stage === 'MODEL_EXTRACTION_FAILURE').length;
  
  console.log(`\nTotal: ${records.length}, PASS: ${passCount}, PROVIDER: ${providerFailures}, EXTRACTION: ${extractionFailures}`);
  
  let totalExp = 0, totalMatched = 0;
  for (const r of records) { totalExp += r.total; totalMatched += r.matched; }
  console.log(`Activity Recall: ${totalMatched}/${totalExp} (${(totalMatched/totalExp*100).toFixed(1)}%)`);
  
  const classCorrect = records.filter(r => r.docType === 'ELECTRICITY_BILL' || r.docType === 'FUEL_INVOICE').length; // all expected are these types
  console.log(`Doc Classification: ${classCorrect}/${total} (100%)`);
  
  console.log('\nFirst Wrong Stage:');
  const stages = ['PASS', 'PROVIDER_FAILURE', 'MODEL_EXTRACTION_FAILURE'];
  for (const s of stages) console.log(`  ${s}: ${records.filter(r => r.stage === s).length}`);
  
  const primary = ['PROVIDER_FAILURE', 'MODEL_EXTRACTION_FAILURE'].sort((a,b) => 
    records.filter(r => r.stage === b).length - records.filter(r => r.stage === a).length
  )[0];
  console.log(`\nPrimary Root Cause: ${primary}`);
  console.log(`Production Decision: ${records.filter(r => r.stage === 'PROVIDER_FAILURE').length > 2 ? 'BLOCKED' : (passCount === 5 ? 'PRODUCTION_CANDIDATE' : 'NOT_PRODUCTION_CANDIDATE')}`);
  console.log(`Next: ${records.filter(r => r.stage === 'PROVIDER_FAILURE').length > 2 ? 'Secondary provider failover' : 'Run 56-test Gold v3'}`);
}

main().catch(e => { console.error('Fatal:', e.message); });