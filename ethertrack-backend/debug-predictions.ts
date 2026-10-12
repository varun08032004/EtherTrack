import { EXAMPLES_BY_SPLIT } from './src/services/ai/benchmark/data/gold/gold-dataset-v3';
import { FeatureBuilder, Trainer } from './src/services/ml/training/trainer';
import { DocumentClassifierML } from './src/services/ml/documentClassifierML';

interface MLExample {
  description: string;
  supplier?: string;
  documentContext?: string;
  unit?: string;
  documentType?: string;
  geography?: string;
  quantity?: number;
}

interface MLLabel {
  documentType: string;
}

function convertGoldToMLFormat(examples: any[]): { inputs: MLExample[]; labels: MLLabel[] } {
  const inputs: MLExample[] = [];
  const labels: MLLabel[] = [];
  
  for (const ex of examples) {
    let description = '';
    if (ex.activities && ex.activities.length > 0) {
      description = ex.activities.map((a: any) => a.rawText).join(' ');
    } else if (ex.document.rawText) {
      description = ex.document.rawText;
    } else {
      const parts = [];
      if (ex.document.supplier) parts.push(ex.document.supplier);
      if (ex.document.invoiceNumber) parts.push(`Invoice: ${ex.document.invoiceNumber}`);
      if (ex.document.documentDate) parts.push(`Date: ${ex.document.documentDate}`);
      if (ex.document.facility) parts.push(`Facility: ${ex.document.facility}`);
      if (ex.document.billingPeriodStart && ex.document.billingPeriodEnd) {
        parts.push(`Billing Period: ${ex.document.billingPeriodStart} - ${ex.document.billingPeriodEnd}`);
      }
      for (const act of ex.activities) {
        parts.push(act.rawText);
      }
      if (ex.document.totalAmount) parts.push(`Total: ${ex.document.totalAmount}`);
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
    
    inputs.push(input);
    labels.push({ documentType: ex.document.documentType });
  }
  
  return { inputs, labels };
}

const trainData = convertGoldToMLFormat(EXAMPLES_BY_SPLIT.train);
const valData = convertGoldToMLFormat(EXAMPLES_BY_SPLIT.validation);
const classLabels = [...new Set(trainData.labels.map(l => l.documentType))].sort();
const labelToIdx = new Map(classLabels.map((l, i) => [l, i]));
const yTrain = trainData.labels.map(l => labelToIdx.get(l.documentType)!);
const yVal = valData.labels.map(l => labelToIdx.get(l.documentType)!);

const trainTexts = trainData.inputs.map(input => 
  `${input.description} ${input.supplier || ''} ${input.documentContext || ''} ${input.unit || ''} ${input.documentType || ''} ${input.geography || ''}`
);
const valTexts = valData.inputs.map(input => 
  `${input.description} ${input.supplier || ''} ${input.documentContext || ''} ${input.unit || ''} ${input.documentType || ''} ${input.geography || ''}`
);

const { vocabulary, idf, featureNames } = FeatureBuilder.buildVocabulary(trainTexts, {
  ngramRange: [1, 2],
  maxFeatures: 5000,
  minDF: 1,
  maxDF: 0.95
});

const XTrain = FeatureBuilder.transform(trainTexts, vocabulary, idf, [1, 2]);
const XVal = FeatureBuilder.transform(valTexts, vocabulary, idf, [1, 2]);

console.log('Training model...');
const { weights, intercept } = await Trainer.trainLogisticRegression(
  XTrain,
  yTrain,
  classLabels,
  { C: 1.0, maxIter: 200, learningRate: 0.05, tol: 1e-4, randomSeed: 42, classWeight: 'balanced' }
);

console.log('Creating classifier...');
const artifact = {
  modelType: 'TF-IDF + Logistic Regression',
  version: '1.0.0',
  trainedAt: new Date().toISOString(),
  config: { C: 1.0, maxIter: 200, learningRate: 0.05, tol: 1e-4, randomSeed: 42, classWeight: 'balanced', ngramRange: [1, 2], maxFeatures: 5000, minDF: 1, maxDF: 0.95 },
  weights: Array.from(weights),
  intercept: Array.from(intercept),
  vocabulary: Array.from(vocabulary.entries()),
  idf: Array.from(idf),
  classLabels,
  featureNames,
  metadata: { dataset: 'Gold v3.0', artifactHash: '', evaluationMetrics: {} }
};

const classifier = new DocumentClassifierML();
classifier.loadArtifact(artifact);

console.log('\nValidation predictions:');
for (let i = 0; i < valData.inputs.length; i++) {
  const result = await classifier.predict(valData.inputs[i]);
  const trueLabel = valData.labels[i].documentType;
  const correct = result.documentType === trueLabel ? '✓' : '✗';
  console.log(`  ${correct} True: ${trueLabel.padEnd(25)} Pred: ${result.documentType.padEnd(25)} Conf: ${result.confidence.toFixed(3)}`);
  if (result.alternatives.length > 0) {
    console.log(`       Alternatives: ${result.alternatives.map(a => `${a.documentType}=${a.confidence.toFixed(3)}`).join(', ')}`);
  }
}

console.log('\nTraining predictions (first 20):');
for (let i = 0; i < Math.min(20, trainData.inputs.length); i++) {
  const result = await classifier.predict(trainData.inputs[i]);
  const trueLabel = trainData.labels[i].documentType;
  const correct = result.documentType === trueLabel ? '✓' : '✗';
  console.log(`  ${correct} True: ${trueLabel.padEnd(25)} Pred: ${result.documentType.padEnd(25)} Conf: ${result.confidence.toFixed(3)}`);
}