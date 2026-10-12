import { EXAMPLES_BY_SPLIT } from './src/services/ai/benchmark/data/gold/gold-dataset-v3';
import { TwoPassExtractor, createTwoPassExtractor } from './src/services/ingestion/ai/twoPassExtractor';
import { classifyDocumentML } from './src/services/ingestion/ai/mlDocumentClassifier';
import type { AIExtractionContext } from './src/services/ingestion/ai/types';

async function runRegressions() {
  console.log('=== Petrol/LPG & Freight Regression Tests ===\n');
  
  // Find test examples for petrol, LPG, and freight
  const petrolExamples = EXAMPLES_BY_SPLIT.test.filter(e => 
    e.id.includes('petrol') || e.id.includes('lpg') || e.id.includes('png')
  );
  
  const freightExamples = EXAMPLES_BY_SPLIT.test.filter(e => 
    e.id.includes('freight')
  );
  
  console.log(`Petrol/LPG test examples: ${petrolExamples.length}`);
  console.log(`Freight test examples: ${freightExamples.length}\n`);
  
  // Build document text from ground truth
  function buildDocumentText(example: any): string {
    const lines: string[] = [];
    lines.push(`${example.document.supplier || 'Unknown Supplier'}`);
    if (example.document.invoiceNumber) {
      lines.push(`Invoice: ${example.document.invoiceNumber}`);
    }
    if (example.document.documentDate) {
      lines.push(`Date: ${example.document.documentDate}`);
    }
    if (example.document.facility) {
      lines.push(`Facility: ${example.document.facility}`);
    }
    if (example.document.billingPeriodStart && example.document.billingPeriodEnd) {
      lines.push(`Billing Period: ${example.document.billingPeriodStart} - ${example.document.billingPeriodEnd}`);
    }
    for (const act of example.activities) {
      lines.push(act.rawText);
    }
    if (example.document.totalAmount) {
      lines.push(`Total: ${example.document.totalAmount}`);
    }
    if (example.document.hasGST) {
      lines.push('GST');
    }
    return lines.join('\n');
  }
  
  // Test petrol/LPG examples
  console.log('--- Petrol/LPG Regression ---');
  for (const example of petrolExamples) {
    const text = buildDocumentText(example);
    const classification = await classifyDocumentML(text, 'application/pdf', {
      hasText: text.length > 0,
      fileName: `${example.id}.pdf`
    });
    
    const expectedType = example.document.documentType;
    const predictedType = classification.documentType;
    const correct = predictedType === expectedType;
    
    console.log(`${correct ? '✓' : '✗'} ${example.id}: expected=${expectedType}, predicted=${predictedType}, conf=${classification.confidence.toFixed(3)}`);
  }
  
  // Test freight examples
  console.log('\n--- Freight Regression ---');
  for (const example of freightExamples) {
    const text = buildDocumentText(example);
    const classification = await classifyDocumentML(text, 'application/pdf', {
      hasText: text.length > 0,
      fileName: `${example.id}.pdf`
    });
    
    const expectedType = example.document.documentType;
    const predictedType = classification.documentType;
    const correct = predictedType === expectedType;
    
    console.log(`${correct ? '✓' : '✗'} ${example.id}: expected=${expectedType}, predicted=${predictedType}, conf=${classification.confidence.toFixed(3)}`);
  }
  
  // Test full extraction on a few examples
  console.log('\n--- Full Extraction Test (Petrol/LPG) ---');
  const context: AIExtractionContext = {
    organizationId: 'test-org',
    userId: 'test-user',
    facilityRegistry: [],
    assetRegistry: [],
    emissionSourceRegistry: [],
    businessUnits: [],
    reportingPeriod: {
      periodId: 'test-period',
      startDate: '2024-01-01',
      endDate: '2024-12-31',
    },
  };
  
  const extractor = createTwoPassExtractor({
    enablePass1Discovery: true,
    enablePass2Extraction: true,
    enableValidation: true,
    enableRetry: false,
    maxRetries: 0,
    retryOnIncomplete: false,
  });
  
  for (const example of petrolExamples.slice(0, 2)) {
    const text = buildDocumentText(example);
    const classification = await classifyDocumentML(text, 'application/pdf', {
      hasText: text.length > 0,
      fileName: `${example.id}.pdf`
    });
    
    try {
      const result = await extractor.extract(text, classification, context);
      console.log(`\n${example.id}:`);
      console.log(`  Document type: ${classification.documentType} (conf: ${classification.confidence.toFixed(3)})`);
      console.log(`  Activities found: ${result.finalActivities.length}`);
      for (const act of result.finalActivities) {
        console.log(`  - ${act.classification.activityType}: ${act.reconstructedActivity.fields.quantity?.value} ${act.reconstructedActivity.fields.unit?.value} (conf: ${act.confidence.overall.toFixed(3)})`);
      }
      console.log(`  Validation: ${result.validation.recommendation}`);
    } catch (error) {
      console.log(`\n${example.id}: EXTRACTION ERROR - ${error.message}`);
    }
  }
  
  for (const example of freightExamples.slice(0, 2)) {
    const text = buildDocumentText(example);
    const classification = await classifyDocumentML(text, 'application/pdf', {
      hasText: text.length > 0,
      fileName: `${example.id}.pdf`
    });
    
    try {
      const result = await extractor.extract(text, classification, context);
      console.log(`\n${example.id}:`);
      console.log(`  Document type: ${classification.documentType} (conf: ${classification.confidence.toFixed(3)})`);
      console.log(`  Activities found: ${result.finalActivities.length}`);
      for (const act of result.finalActivities) {
        console.log(`  - ${act.classification.activityType}: ${act.reconstructedActivity.fields.quantity?.value} ${act.reconstructedActivity.fields.unit?.value} (conf: ${act.confidence.overall.toFixed(3)})`);
      }
      console.log(`  Validation: ${result.validation.recommendation}`);
    } catch (error) {
      console.log(`\n${example.id}: EXTRACTION ERROR - ${error.message}`);
    }
  }
  
  console.log('\n=== Regression Complete ===');
}

runRegressions().catch(console.error);