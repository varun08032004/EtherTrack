import { EXAMPLES_BY_SPLIT } from './src/services/ai/benchmark/data/gold/gold-dataset-v3';
import { FeatureBuilder } from './src/services/ml/training/trainer';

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
const classLabels = [...new Set(trainData.labels.map(l => l.documentType))].sort();
const labelToIdx = new Map(classLabels.map((l, i) => [l, i]));
const yTrain = trainData.labels.map(l => labelToIdx.get(l.documentType)!);

console.log('Class labels:', classLabels);
console.log('yTrain distribution:');
const counts = new Array(classLabels.length).fill(0);
for (const y of yTrain) counts[y]++;
for (let i = 0; i < classLabels.length; i++) {
  console.log(`  ${classLabels[i]}: ${counts[i]}`);
}

// Compute balanced weights
const nSamplesTotal = yTrain.length;
const nClasses = classLabels.length;
const sampleWeights: number[] = [];
for (const label of yTrain) {
  const weight = nSamplesTotal / (nClasses * counts[label]);
  sampleWeights.push(weight);
}

console.log('\nSample weights for first 20 samples:');
for (let i = 0; i < Math.min(20, yTrain.length); i++) {
  console.log(`  Sample ${i}: class=${classLabels[yTrain[i]]}, weight=${sampleWeights[i].toFixed(2)}`);
}

console.log('\nAverage weight per class:');
for (let i = 0; i < nClasses; i++) {
  const classSamples = sampleWeights.filter((_, idx) => yTrain[idx] === i);
  const avgWeight = classSamples.reduce((a, b) => a + b, 0) / classSamples.length;
  console.log(`  ${classLabels[i]}: ${avgWeight.toFixed(2)}`);
}