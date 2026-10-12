import 'dotenv/config';
import { aiModelGateway } from '../../services/ai/modelGateway.mts';
import { TwoPassExtractor, createTwoPassExtractor } from '../../services/ingestion/ai/twoPassExtractor';
import { classifyDocumentML } from '../../services/ingestion/ai/mlDocumentClassifier';
import { EXAMPLES_BY_SPLIT } from '../../services/ai/benchmark/data/gold/gold-dataset-v3';

process.env.AI_MOCK_PROVIDER = 'false';

async function test() {
  await aiModelGateway.initialize();
  
  const twoPassExtractor = createTwoPassExtractor({
    enablePass1Discovery: true,
    enablePass2Extraction: true,
    enableValidation: true,
    enableRetry: true,
    maxRetries: 1,
    retryOnIncomplete: true,
  });
  
  const testExamples = EXAMPLES_BY_SPLIT.test;
  const exampleId = 'gold-diesel-069';
  const example = testExamples.find(e => e.id === exampleId);
  if (!example) { console.log('NOT FOUND'); return; }
  
  const parts = [];
  if (example.document.supplier) parts.push('Supplier: ' + example.document.supplier);
  if (example.document.invoiceNumber) parts.push('Invoice: ' + example.document.invoiceNumber);
  if (example.document.documentDate) parts.push('Date: ' + example.document.documentDate);
  if (example.document.facility) parts.push('Facility: ' + example.document.facility);
  if (example.document.billingPeriodStart && example.document.billingPeriodEnd) {
    parts.push('Billing Period: ' + example.document.billingPeriodStart + ' - ' + example.document.billingPeriodEnd);
  }
  for (const act of example.activities) {
    parts.push(act.rawText);
  }
  if (example.document.totalAmount) parts.push('Total: ' + example.document.totalAmount);
  if (example.document.hasGST) parts.push('GST');
  const documentText = parts.join('\n');
  
  console.log('Document text:', documentText);
  console.log('Expected:', example.activities.map(a => a.canonicalActivity + ' ' + a.canonicalQuantity + ' ' + a.canonicalUnit).join(', '));
  
  const classification = await classifyDocumentML(documentText, 'text/plain', { hasText: true });
  console.log('Doc type:', classification.documentType, '(expected', example.document.documentType + ')');
  
  const context = {
    organizationId: '00000000-0000-0000-0000-000000000001',
    userId: '00000000-0000-0000-0000-000000000002',
  };
  
  const result = await twoPassExtractor.extract(documentText, classification, context);
  console.log('Pass 1:', result.pass1.activities.length, 'candidates');
  console.log('Pass 2:', result.pass2.length, 'extractions');
  console.log('Final:', result.finalActivities.length, 'activities');
  for (const act of result.finalActivities) {
    console.log('  -', act.classification.activityType, 'qty=' + act.reconstructedActivity.fields.quantity?.value, act.reconstructedActivity.fields.unit?.value);
  }
  console.log('Expected:', example.activities.map(a => a.canonicalActivity + ' ' + a.canonicalQuantity + ' ' + a.canonicalUnit).join(', '));
}

test().catch(e => { console.error('Error:', e.message); console.error(e.stack); });