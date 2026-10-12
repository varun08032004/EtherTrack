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

function convertGoldToMLFormat(examples: any[]): MLExample[] {
  const inputs: MLExample[] = [];
  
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
  }
  
  return inputs;
}

const trainInputs = convertGoldToMLFormat(EXAMPLES_BY_SPLIT.train);
const trainTexts = trainInputs.map(input => 
  `${input.description} ${input.supplier || ''} ${input.documentContext || ''} ${input.unit || ''} ${input.documentType || ''} ${input.geography || ''}`
);

const { vocabulary, idf, featureNames } = FeatureBuilder.buildVocabulary(trainTexts, {
  ngramRange: [1, 2],
  maxFeatures: 5000,
  minDF: 1,
  maxDF: 0.95
});

console.log('Vocabulary size:', vocabulary.size);
console.log('Feature names (first 30):', featureNames.slice(0, 30));

// Check a few sample texts and their features
for (let i = 0; i < 5; i++) {
  const text = trainTexts[i];
  const features = FeatureBuilder.transform([text], vocabulary, idf, [1, 2])[0];
  const nonZero = [];
  for (let j = 0; j < features.length; j++) {
    if (features[j] > 0) {
      nonZero.push({ feature: featureNames[j], value: features[j] });
    }
  }
  console.log(`\nSample ${i} (class: ${EXAMPLES_BY_SPLIT.train[i].document.documentType}):`);
  console.log(`  Text: ${text.substring(0, 100)}...`);
  console.log(`  Non-zero features (${nonZero.length}):`, nonZero.slice(0, 20));
}

// Check IDF values
console.log('\nIDF stats:');
const idfValues = Array.from(idf);
console.log(`  Min: ${Math.min(...idfValues).toFixed(3)}, Max: ${Math.max(...idfValues).toFixed(3)}, Mean: ${(idfValues.reduce((a,b)=>a+b,0)/idfValues.length).toFixed(3)}`);

// Check feature stats for a few key terms
const keyTerms = ['electricity', 'diesel', 'fuel', 'freight', 'transport', 'travel', 'waste', 'purchase', 'refrigerant', 'r410a', 'r22'];
for (const term of keyTerms) {
  const idx = vocabulary.get(term);
  if (idx !== undefined) {
    console.log(`  ${term}: vocab_idx=${idx}, idf=${idf[idx].toFixed(3)}`);
  } else {
    console.log(`  ${term}: NOT IN VOCABULARY`);
  }
}