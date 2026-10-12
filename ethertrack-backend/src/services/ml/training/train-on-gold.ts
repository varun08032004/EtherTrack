/**
 * Train ML Classifier on Gold Dataset v2.0
 * 
 * Uses the Carbon AI Gold Dataset for training and evaluation
 * with strict train/validation/test separation.
 */

import 'dotenv/config';
import { FeatureBuilder } from './trainer';
import { Trainer } from './trainer';
import { Evaluator } from './trainer';
import { ModelSerializer } from './trainer';
import { ActivityClassifierML } from '../activityClassifierML';
import { EXAMPLES_BY_SPLIT, GOLD_DATASET_V2 } from '../../ai/benchmark/data/gold/gold-dataset-v2';
import { createHash } from 'crypto';
import { TextEncoder } from 'util';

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
  activity: string;
  scope: number;
  category: string;
}

interface MLData {
  inputs: MLExample[];
  labels: MLLabel[];
}

interface MLLabel {
  activity: string;
  scope: number;
  category: string;
}

async function main() {
  console.log('=== Training ML Classifier on Gold Dataset v2.0 ===\n');
  
  // Load gold dataset examples
  const trainExamples = EXAMPLES_BY_SPLIT.train;
  const valExamples = EXAMPLES_BY_SPLIT.validation;
  const testExamples = EXAMPLES_BY_SPLIT.test;
  
  console.log(`Dataset splits:`);
  console.log(`  Train: ${trainExamples.length} examples`);
  console.log(`  Validation: ${valExamples.length} examples`);
  console.log(`  Test: ${testExamples.length} examples`);
  console.log(`  Holdout: ${EXAMPLES_BY_SPLIT.holdout.length} examples (never used)`);
  
  // Convert gold examples to ML training format
  const trainData = convertGoldToMLFormat(trainExamples);
  const valData = convertGoldToMLFormat(valExamples);
  const testData = convertGoldToMLFormat(testExamples);
  
  console.log(`\nTraining data: ${trainData.inputs.length} examples`);
  console.log(`Validation data: ${valData.inputs.length} examples`);
  console.log(`Test data: ${testData.inputs.length} examples`);
  
  // Build vocabulary from training data
  console.log('\nBuilding vocabulary...');
  const trainTexts = trainData.inputs.map(input => 
    `${input.description} ${input.supplier || ''} ${input.documentContext || ''} ${input.unit || ''} ${input.documentType || ''} ${input.geography || ''}`
  );
  
  const { vocabulary, idf, featureNames } = FeatureBuilder.buildVocabulary(trainTexts, {
    ngramRange: [1, 2],
    maxFeatures: 5000,
    minDF: 1,  // Lower minDF for small dataset
    maxDF: 0.95
  });
  
  console.log(`Vocabulary size: ${vocabulary.size}`);
  
  // Transform training data
  const XTrain = FeatureBuilder.transform(trainTexts, vocabulary, idf, [1, 2]);
  
  // Convert labels to indices
  const classLabels = [...new Set(trainData.labels.map(l => l.activity))].sort();
  const labelToIdx = new Map(classLabels.map((l, i) => [l, i]));
  const yTrain = trainData.labels.map(l => labelToIdx.get(l.activity)!);
  
  // Transform validation data
  const valTexts = valData.inputs.map(input => 
    `${input.description} ${input.supplier || ''} ${input.documentContext || ''} ${input.unit || ''} ${input.documentType || ''} ${input.geography || ''}`
  );
  const XVal = FeatureBuilder.transform(valTexts, vocabulary, idf, [1, 2]);
  const yVal = valData.labels.map(l => labelToIdx.get(l.activity)!);
  
  // Transform test data
  const testTexts = testData.inputs.map(input => 
    `${input.description} ${input.supplier || ''} ${input.documentContext || ''} ${input.unit || ''} ${input.documentType || ''} ${input.geography || ''}`
  );
  const XTest = FeatureBuilder.transform(testTexts, vocabulary, idf, [1, 2]);
  const yTest = testData.labels.map(l => labelToIdx.get(l.activity)!);
  
console.log(`\nTraining: ${XTrain.length} examples, ${classLabels.length} classes`);
  console.log(`Validation: ${valData.inputs.length} examples`);
  console.log(`Test: ${testData.inputs.length} examples`);
  
  // Train multiple model configurations
  const configs = [
    { C: 0.1, maxIter: 200, learningRate: 0.01, tol: 1e-4, randomSeed: 42, name: 'LR-C0.1' },
    { C: 1.0, maxIter: 200, learningRate: 0.01, tol: 1e-4, randomSeed: 42, name: 'LR-C1.0' },
    { C: 10.0, maxIter: 200, learningRate: 0.01, tol: 1e-4, randomSeed: 42, name: 'LR-C10' },
    { C: 100.0, maxIter: 200, learningRate: 0.01, tol: 1e-4, randomSeed: 42, name: 'LR-C100' },
  ];
  
  let bestModel = null;
  let bestValF1 = 0;
  let bestConfig = null;
  
  for (const config of configs) {
    console.log(`\n=== Training ${config.name} ===`);
    console.log(`C=${config.C}, maxIter=${config.maxIter}, lr=${config.learningRate}`);
    
    const XTrain = trainData.inputs.map((_, i) => FeatureBuilder.transform([`${trainData.inputs[i].description} ${trainData.inputs[i].supplier || ''} ${trainData.inputs[i].documentContext || ''} ${trainData.inputs[i].unit || ''} ${trainData.inputs[i].documentType || ''} ${trainData.inputs[i].geography || ''}`], vocabulary, idf, [1, 2])[0]);
    const yTrain = trainData.labels.map(l => labelToIdx.get(l.activity)!);
    
    const { weights, intercept } = await Trainer.trainLogisticRegression(
      XTrain,
      trainData.labels.map(l => labelToIdx.get(l.activity)!),
      classLabels,
      { C: config.C, maxIter: config.maxIter, learningRate: config.learningRate, tol: config.tol, randomSeed: config.randomSeed }
    );
    
    // Create model artifact for evaluation
    const artifact = createArtifact(weights, intercept, vocabulary, idf, classLabels, featureNames, config);
    
    // Evaluate on validation set
    const classifier = new ActivityClassifierML();
    classifier.loadArtifact(artifact);
    
    const valEvaluation = await Evaluator.evaluate(
      classifier,
      { inputs: valData.inputs, labels: valData.labels },
      classLabels
    );
    
    console.log(`Validation Accuracy: ${valEvaluation.accuracy.toFixed(4)}`);
    console.log(`Validation Macro F1: ${valEvaluation.macroF1.toFixed(4)}`);
    console.log(`Validation Weighted F1: ${valEvaluation.weightedF1.toFixed(4)}`);
    
    if (valEvaluation.macroF1 > bestValF1) {
      bestValF1 = valEvaluation.macroF1;
      bestModel = { weights, intercept };
      bestConfig = config;
      console.log(`*** NEW BEST MODEL ***`);
    }
  }
  
  console.log(`\n=== BEST MODEL: ${bestConfig.name} ===`);
  console.log(`Validation Macro F1: ${bestValF1.toFixed(4)}`);
  
  // Evaluate best model on test set
  const bestArtifact = createArtifact(bestModel.weights, bestModel.intercept, vocabulary, idf, classLabels, featureNames, bestConfig);
  const finalClassifier = new ActivityClassifierML();
  finalClassifier.loadArtifact(bestArtifact);
  
  const testEvaluation = await Evaluator.evaluate(
    finalClassifier,
    { inputs: testData.inputs, labels: testData.labels },
    classLabels
  );
  
  console.log('\n=== TEST SET RESULTS ===');
  console.log(`Accuracy: ${testEvaluation.accuracy.toFixed(4)}`);
  console.log(`Macro F1: ${testEvaluation.macroF1.toFixed(4)}`);
  console.log(`Weighted F1: ${testEvaluation.weightedF1.toFixed(4)}`);
  console.log(`Micro F1: ${testEvaluation.microF1.toFixed(4)}`);
  
  console.log('\nPer-class metrics:');
  for (const [label, metrics] of Object.entries(testEvaluation.perClassMetrics)) {
    console.log(`  ${label}: P=${metrics.precision.toFixed(3)}, R=${metrics.recall.toFixed(3)}, F1=${metrics.f1.toFixed(3)}, Support=${metrics.support}`);
  }
  
  console.log('\nConfusion Matrix:');
  console.log(testEvaluation.classificationReport);
  
  // Save best model artifact
  const finalArtifact = createArtifact(bestModel.weights, bestModel.intercept, vocabulary, idf, classLabels, featureNames, bestConfig);
  finalArtifact.metadata.evaluationMetrics = {
    accuracy: testEvaluation.accuracy,
    macroF1: testEvaluation.macroF1,
    perClassF1: Object.fromEntries(Object.entries(testEvaluation.perClassMetrics).map(([k, v]) => [k, v.f1])),
  };
  
  const artifactHash = createHash('sha256').update(JSON.stringify({
    weights: Array.from(bestModel.weights),
    intercept: Array.from(bestModel.intercept),
    vocabulary: Array.from(vocabulary.keys()),
    idf: Array.from(idf),
    classLabels,
    featureNames,
  })).digest('hex').substring(0, 16);
  
  finalArtifact.metadata.artifactHash = artifactHash;
  finalArtifact.metadata.evaluationMetrics.accuracy = testEvaluation.accuracy;
  finalArtifact.metadata.evaluationMetrics.macroF1 = testEvaluation.macroF1;
  
  // Save artifact
  const fs = await import('fs');
  const path = await import('path');
  const outDir = './src/services/ml/artifacts';
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }
  const artifactPath = path.join(outDir, `carbon_activity_classifier_gold_v2_${Date.now()}.json`);
  fs.writeFileSync(artifactPath, JSON.stringify(finalArtifact, null, 2));
  console.log(`\nModel saved to: ${artifactPath}`);
  
  // Also save as latest
  fs.writeFileSync('./src/services/ml/artifacts/carbon_activity_classifier_latest.json', JSON.stringify(finalArtifact, null, 2));
  console.log('Also saved as latest');
  
  // Print final metrics summary
  console.log('\n=== FINAL MODEL SUMMARY ===');
  console.log(`Model: TF-IDF + Logistic Regression (C=${bestConfig.C})`);
  console.log(`Training Examples: ${trainData.inputs.length}`);
  console.log(`Validation Examples: ${valData.inputs.length}`);
  console.log(`Test Examples: ${testData.inputs.length}`);
  console.log(`Classes: ${classLabels.length}`);
  console.log(`Vocabulary Size: ${vocabulary.size}`);
  console.log(`Test Accuracy: ${testEvaluation.accuracy.toFixed(4)}`);
  console.log(`Test Macro F1: ${testEvaluation.macroF1.toFixed(4)}`);
  console.log(`Test Weighted F1: ${testEvaluation.weightedF1.toFixed(4)}`);
  console.log(`Artifact Hash: ${artifactHash}`);
}

function convertGoldToMLFormat(examples: any[]): { inputs: MLExample[]; labels: MLLabel[] } {
  const inputs: MLExample[] = [];
  const labels: MLLabel[] = [];
  
  for (const ex of examples) {
    for (const activity of ex.activities) {
      const input: MLExample = {
        description: activity.rawText,
        supplier: ex.document.supplier,
        documentContext: ex.document.documentType,
        unit: activity.rawUnit,
        documentType: ex.document.documentType,
        geography: ex.document.geography,
        quantity: activity.canonicalQuantity,
      };
      
      inputs.push(input);
      labels.push({
        activity: activity.canonicalActivity,
        scope: activity.scope,
        category: activity.scopeCategory,
      });
    }
  }
  
  return { inputs, labels };
}

function createArtifact(
  weights: Float32Array, 
  intercept: Float32Array, 
  vocabulary: Map<string, number>, 
  idf: Float32Array, 
  classLabels: string[], 
  featureNames: string[], 
  config: any
) {
  return {
    metadata: {
      modelName: 'carbon_activity_classifier',
      modelVersion: `gold-v2-${Date.now()}`,
      modelType: 'activity_classification',
      taskType: 'classification',
      trainingDatasetVersion: GOLD_DATASET_V2.version,
      featureVersion: 'tfidf-v2-gold',
      trainingTimestamp: new Date().toISOString(),
      evaluationMetrics: { accuracy: 0, macroF1: 0, perClassF1: {} },
      artifactHash: '',
      hyperparameters: { C: config.C, maxIter: config.maxIter, learningRate: config.learningRate, tol: config.tol },
      trainingExamples: 0,
      validationExamples: 0,
      classes: classLabels,
    },
    weights,
    intercept,
    vocabulary: Array.from(vocabulary.keys()),
    idf,
    classLabels,
    featureNames,
  };
}

main().catch(err => {
  console.error('Training failed:', err);
  process.exit(1);
});