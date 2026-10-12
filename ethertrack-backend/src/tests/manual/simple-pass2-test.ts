import 'dotenv/config';
import { aiModelGateway } from '../../services/ai/modelGateway.mts';
import { ActivityNormalizationEngine } from '../../services/activityNormalizationService';
import { FactorResolutionService } from '../../services/factorResolutionService';
import { CalculationEngine } from '../../services/calculationEngine/CalculationEngine';
import { TwoPassExtractor, createTwoPassExtractor } from '../../services/ingestion/ai/twoPassExtractor';
import { classifyDocumentML } from '../../services/ingestion/ai/mlDocumentClassifier';
import { EXAMPLES_BY_SPLIT } from '../../services/ai/benchmark/data/gold/gold-dataset-v3';

async function main() {
  console.log('Starting simple Pass 2 test...');
  await aiModelGateway.initialize();

  const twoPassExtractor = createTwoPassExtractor({
    enablePass1Discovery: true,
    enablePass2Extraction: true,
    enableValidation: true,
    enableRetry: true,
    maxRetries: 1,
    retryOnIncomplete: true,
  });

  const normalizationEngine = new ActivityNormalizationEngine();
  await normalizationEngine.initialize();

  const factorService = new FactorResolutionService();
  const calculationEngine = new CalculationEngine();
  await calculationEngine.initialize();

  const examples = EXAMPLES_BY_SPLIT.test;
  console.log('Testing', examples.length, 'examples');

  let completed = 0;
  for (const ex of examples) {
    completed++;
    console.log('[' + completed + '/' + examples.length + '] ' + ex.id);

    let documentText = '';
    if (ex.activities && ex.activities.length > 0) {
      documentText = ex.activities.map(a => a.rawText).join(' ');
    } else if (ex.document.rawText) {
      documentText = ex.document.rawText;
    } else {
      const parts = [];
      if (ex.document.supplier) parts.push(ex.document.supplier);
      if (ex.document.invoiceNumber) parts.push('Invoice: ' + ex.document.invoiceNumber);
      if (ex.document.documentDate) parts.push('Date: ' + ex.document.documentDate);
      if (ex.document.facility) parts.push('Facility: ' + ex.document.facility);
      if (ex.document.billingPeriodStart && ex.document.billingPeriodEnd) {
        parts.push('Billing Period: ' + ex.document.billingPeriodStart + ' - ' + ex.document.billingPeriodEnd);
      }
      for (const act of ex.activities) {
        parts.push(act.rawText);
      }
      if (ex.document.totalAmount) parts.push('Total: ' + ex.document.totalAmount);
      if (ex.document.hasGST) parts.push('GST');
      documentText = parts.join('\n');
    }

    const classification = await classifyDocumentML(documentText, 'text/plain', { hasText: true });
    console.log('  Doc type:', classification.documentType, '(expected:', ex.document.documentType + ')');

    const context = {
      organizationId: '00000000-0000-0000-0000-000000000001',
      userId: '00000000-0000-0000-0000-000000000002',
    };

    try {
      const result = await twoPassExtractor.extract(documentText, classification, context);
      console.log('  Activities found:', result.finalActivities.length);
      for (const act of result.finalActivities) {
        console.log('  - Activity:', act.classification.activityType);
      }
    } catch (e) {
      console.log('  ERROR:', e.message);
    }

    if (completed >= 3) break;
  }

  console.log('Done');
}

main().catch(console.error);