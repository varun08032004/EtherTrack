import 'dotenv/config';
import { aiModelGateway } from '../../services/ai/modelGateway.mts';
import { TwoPassExtractor, createTwoPassExtractor } from '../../services/ingestion/ai/twoPassExtractor';
import { classifyDocumentML } from '../../services/ingestion/ai/mlDocumentClassifier';
import { EXAMPLES_BY_SPLIT } from '../../services/ai/benchmark/data/gold/gold-dataset-v3';

process.env.AI_MOCK_PROVIDER = 'false';

const SELECTED_EXAMPLES = [
  'gold-electricity-005', 'gold-electricity-017', 'gold-diesel-069',
  'gold-petrol-117', 'gold-lpg-171', 'gold-png-249',
  'gold-freight-287', 'gold-travel-337', 'gold-waste-401', 'gold-refrigerant-457',
];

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
  console.log('5.7T.1 Quick Forensic (10 docs)');
  await aiModelGateway.initialize();
  
  const testExamples = EXAMPLES_BY_SPLIT.test;
  
  for (let i = 0; i < 10; i++) {
    const exampleId = ['gold-electricity-005', 'gold-electricity-017', 'gold-diesel-069',
      'gold-petrol-117', 'gold-lpg-171', 'gold-png-249',
      'gold-freight-287', 'gold-travel-337', 'gold-waste-401', 'gold-refrigerant-457'][i];
    
    console.log(`\n[${i+1}/10] ${exampleId}...`);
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
    
    const context = { organizationId: '00000000-0000-0000-0000-000000000001', userId: '00000000-0000-0000-0000-000000000002' };
    
    const classification = await classifyDocumentML(documentText, 'text/plain', { hasText: true });
    console.log(`  Doc: ${classification.documentType} (${classification.confidence.toFixed(2)})`);
    
    const twoPassExtractor = createTwoPassExtractor({
      enablePass1Discovery: true, enablePass2Extraction: true,
      enableValidation: true, enableRetry: true, maxRetries: 1, retryOnIncomplete: true,
    });
    
    try {
      const result = await twoPassExtractor.extract(documentText, classification, context);
      console.log(`  Pass1: ${result.pass1.activities.length} candidates`);
      console.log(`  Pass2: ${result.pass2.length} extractions`);
      for (const act of result.finalActivities) {
        console.log(`    - ${act.classification.activityType} qty=${act.reconstructedActivity.fields.quantity?.value} ${act.reconstructedActivity.fields.unit?.value}`);
      }
    } catch (e) {
      console.log(`  ❌ Error: ${e.message}`);
    }
    await new Promise(r => setTimeout(r, 2000));
  }
  
  console.log('\nDone');
}

main().catch(e => { console.error(e); });