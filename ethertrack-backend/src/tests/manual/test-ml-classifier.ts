import 'dotenv/config';
import { DocumentClassifierML } from '../../services/ml/documentClassifierML';
import { EXAMPLES_BY_SPLIT } from '../../services/ai/benchmark/data/gold/gold-dataset-v3';
import * as fs from 'fs';
import * as path from 'path';

async function main() {
  // Load the trained artifact
  const latestPath = path.join(process.cwd(), 'src/services/ml/artifacts/carbon_document_classifier_latest.json');
  const artifactData = fs.readFileSync(latestPath, 'utf-8');
  const artifact = JSON.parse(artifactData);

  const classifier = new DocumentClassifierML();
  classifier.loadArtifact(artifact);

  console.log('ML Classifier loaded successfully');
  console.log('Classes:', artifact.classLabels);
  console.log('Vocabulary size:', artifact.vocabulary.length);

  const testExamples = EXAMPLES_BY_SPLIT.test;
  console.log('Test examples:', testExamples.length);

  let correct = 0;
  for (const ex of testExamples) {
    // Build input for ML model
    let description = '';
    if (ex.activities && ex.activities.length > 0) {
      description = ex.activities.map(a => a.rawText).join(' ');
    } else if (ex.document.rawText) {
      description = ex.document.rawText;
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
      description = parts.join('\n');
    }
    
    const input = {
      description,
      supplier: ex.document.supplier,
      documentContext: ex.document.documentType,
      unit: ex.activities[0]?.rawUnit || '',
      documentType: ex.document.documentType,
      geography: ex.document.geography,
    };
    
    const result = await classifier.predict(input);
    const predicted = result.documentType;
    const expected = ex.document.documentType;
    const match = predicted === expected ? '✅' : '❌';
    if (match === '✅') correct++;
    console.log(match + ' ' + ex.id + ': expected=' + expected + ', predicted=' + predicted + ', conf=' + result.confidence.toFixed(3));
  }

  console.log('Accuracy: ' + (correct / testExamples.length * 100).toFixed(1) + '% (' + correct + '/' + testExamples.length + ')');
}

main().catch(console.error);