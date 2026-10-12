/**
 * Quick test of document classifier ML
 */

import 'dotenv/config';
import { EXAMPLES_BY_SPLIT } from '../../ai/benchmark/data/gold/gold-dataset-v3';
import { FeatureBuilder, Trainer } from './trainer';

interface MLExample {
  description: string;
  supplier?: string;
  documentContext?: string;
  unit?: string;
  documentType?: string;
  geography?: string;
}

interface MLLabel {
  documentType: string;
}

function convertGoldToMLFormat(examples: any[]) {
  const inputs: any[] = [];
  const labels: any[] = [];
  
  for (const ex of examples) {
    let description = '';
    if (ex.activities && ex.activities.length > 0) {
      description = ex.activities.map((a: any) => a.rawText).join(' ');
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
    
    return {
      inputs: [{
        description,
        supplier: ex.document.supplier,
        documentContext: ex.document.documentType,
        unit: ex.activities[0]?.rawUnit || '',
        documentType: ex.document.documentType,
        geography: ex.document.geography,
      }],
      labels: [{ documentType: ex.document.documentType }]
    };
  }
}

async function quickTest() {
  console.log('=== Quick Document Classifier Test ===\n');
  
  console.log('Train: ' + EXAMPLES_BY_SPLIT.train.length + ', Val: ' + EXAMPLES_BY_SPLIT.validation.length + ', Test: ' + EXAMPLES_BY_SPLIT.test.length);
  
  // Convert all examples
  const trainData = { inputs: [], labels: [] };
  const valData = { inputs: [], labels: [] };
  const testData = { inputs: [], labels: [] };
  
  for (const ex of EXAMPLES_BY_SPLIT.train) {
    const result = convertGoldToMLFormat([ex]);
    trainData.inputs.push(...result.inputs);
    trainData.labels.push(...result.labels);
  }
  for (const ex of EXAMPLES_BY_SPLIT.validation) {
    const result = convertGoldToMLFormat([ex]);
    valData.inputs.push(...result.inputs);
    valData.labels.push(...result.labels);
  }
  for (const ex of EXAMPLES_BY_SPLIT.test) {
    const result = convertGoldToMLFormat([ex]);
    testData.inputs.push(...result.inputs);
    testData.labels.push(...result.labels);
  }
  
  console.log('Train: ' + trainData.inputs.length + ', Val: ' + valData.inputs.length + ', Test: ' + testData.inputs.length);
  
  // Build vocabulary
  const trainTexts = trainData.inputs.map(input => 
    input.description + ' ' + (input.supplier || '') + ' ' + (input.documentContext || '') + ' ' + (input.unit || '') + ' ' + (input.documentType || '') + ' ' + (input.geography || '')
  );
  
  const vocabResult = FeatureBuilder.buildVocabulary(trainTexts, {
    ngramRange: [1, 2],
    maxFeatures: 2000,
    minDF: 1,
    maxDF: 0.95
  });
  
  const vocabulary = vocabResult.vocabulary;
  const idf = vocabResult.idf;
  const featureNames = vocabResult.featureNames;
  
  console.log('Vocabulary size: ' + vocabulary.size);
  
  // Transform
  const XTrain = trainData.inputs.map(input => {
    const text = input.description + ' ' + (input.supplier || '') + ' ' + (input.documentContext || '') + ' ' + (input.unit || '') + ' ' + (input.documentType || '') + ' ' + (input.geography || '');
    return FeatureBuilder.transform([text], vocabulary, idf, [1, 2])[0];
  });
  
  const classLabels = [...new Set(EXAMPLES_BY_SPLIT.train.map((e: any) => e.document.documentType))].sort();
  const labelToIdx = new Map(classLabels.map((l, i) => [l, i]));
  const yTrain = trainData.labels.map(l => labelToIdx.get(l.documentType)!);
  
  // Train a simple model
  console.log('\n=== Training LR-C1.0 ===');
  
  const { weights, intercept } = await Trainer.trainLogisticRegression(
    XTrain,
    yTrain,
    classLabels,
    { C: 1.0, maxIter: 100, learningRate: 0.05, tol: 1e-4, randomSeed: 42 }
  );
  
  console.log('Training done');
  console.log('Weights shape: ' + weights.length + 'x' + weights[0].length);
  console.log('Intercept: ' + intercept);
}

quickTest().catch(console.error);
