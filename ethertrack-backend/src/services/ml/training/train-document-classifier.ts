/**
 * Train Document Classifier on Gold Dataset v3.0
 * 
 * Uses the Carbon AI Gold Dataset v3 for training and evaluation
 * with strict train/validation/test separation.
 * 
 * Document types: ELECTRICITY_BILL, FUEL_INVOICE, FREIGHT_INVOICE,
 * TRAVEL_DOCUMENT, WASTE_MANIFEST, PURCHASE_INVOICE, GST_INVOICE,
 * PRODUCTION_REPORT, ERP_EXPORT, BANK_STATEMENT, UNKNOWN, MULTI_ACTIVITY_DOCUMENT
 */

import 'dotenv/config';
import { FeatureBuilder } from './trainer';
import { Trainer } from './trainer';
import { ModelSerializer } from './trainer';
import { DocumentClassifierML } from '../documentClassifierML';
import { EXAMPLES_BY_SPLIT, GOLD_DATASET_V3 } from '../../ai/benchmark/data/gold/gold-dataset-v3';
import { createHash } from 'crypto';
import { TextEncoder } from 'util';
import * as fs from 'fs';
import * as path from 'path';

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

interface MLData {
  inputs: MLExample[];
  labels: { documentType: string }[];
}

interface EvaluationResult {
  accuracy: number;
  macroF1: number;
  weightedF1: number;
  microF1: number;
  perClassMetrics: Record<string, { precision: number; recall: number; f1: number; support: number }>;
  confusionMatrix: number[][];
  classificationReport: string;
}

async function main() {
  console.log('=== Training Document Classifier on Gold Dataset v3.0 ===\n');
  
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
    `${input.description} ${input.supplier || ''} ${input.documentContext || ''} ${input.unit || ''} ${input.geography || ''}`
  );
  
  const { vocabulary, idf, featureNames } = FeatureBuilder.buildVocabulary(trainTexts, {
    ngramRange: [1, 2],
    maxFeatures: 5000,
    minDF: 1,
    maxDF: 0.99  // Less aggressive filtering
  });
  
  console.log(`Vocabulary size: ${vocabulary.size}`);
  
  // Transform training data
  const XTrain = FeatureBuilder.transform(trainTexts, vocabulary, idf, [1, 2]);
  
  // Convert labels to indices
  const classLabels = [...new Set(trainData.labels.map(l => l.documentType))].sort();
  const labelToIdx = new Map(classLabels.map((l, i) => [l, i]));
  const yTrain = trainData.labels.map(l => labelToIdx.get(l.documentType)!);
  
  // Transform validation data
  const valTexts = valData.inputs.map(input => 
    `${input.description} ${input.supplier || ''} ${input.documentContext || ''} ${input.unit || ''} ${input.geography || ''}`
  );
  const XVal = FeatureBuilder.transform(valTexts, vocabulary, idf, [1, 2]);
  const yVal = valData.labels.map(l => labelToIdx.get(l.documentType)!);
  
  // Transform test data
  const testTexts = testData.inputs.map(input => 
    `${input.description} ${input.supplier || ''} ${input.documentContext || ''} ${input.unit || ''} ${input.geography || ''}`
  );
  const XTest = FeatureBuilder.transform(testTexts, vocabulary, idf, [1, 2]);
  const yTest = testData.labels.map(l => labelToIdx.get(l.documentType)!);
  
  console.log(`\nTraining: ${trainData.inputs.length} examples, ${classLabels.length} classes`);
  console.log(`Validation: ${valData.inputs.length} examples`);
  console.log(`Test: ${testData.inputs.length} examples`);
  
  // Train multiple model configurations
  const configs = [
    { C: 10.0, maxIter: 500, learningRate: 0.1, tol: 1e-5, randomSeed: 42, classWeight: 'balanced', name: 'LR-C10-lr0.1' },
    { C: 5.0, maxIter: 500, learningRate: 0.1, tol: 1e-5, randomSeed: 42, classWeight: 'balanced', name: 'LR-C5-lr0.1' },
    { C: 1.0, maxIter: 500, learningRate: 0.1, tol: 1e-5, randomSeed: 42, classWeight: 'balanced', name: 'LR-C1-lr0.1' },
    { C: 10.0, maxIter: 1000, learningRate: 0.2, tol: 1e-5, randomSeed: 42, classWeight: 'balanced', name: 'LR-C10-lr0.2-1000' },
    { C: 100.0, maxIter: 1000, learningRate: 0.2, tol: 1e-5, randomSeed: 42, classWeight: 'balanced', name: 'LR-C100-lr0.2-1000' },
  ];
  
  let bestModel = null;
  let bestValF1 = 0;
  let bestConfig = null;
  
  for (const config of configs) {
    console.log(`\n=== Training ${config.name} ===`);
    console.log(`C=${config.C}, maxIter=${config.maxIter}, lr=${config.learningRate}`);
    
    const { weights, intercept } = await Trainer.trainLogisticRegression(
      XTrain,
      yTrain,
      classLabels,
      { C: config.C, maxIter: config.maxIter, learningRate: config.learningRate, tol: config.tol, randomSeed: config.randomSeed, classWeight: config.classWeight }
    );
    
    // Create model artifact for evaluation
    const artifact = createArtifact(weights, intercept, vocabulary, idf, classLabels, featureNames, config, 0.1);
    
    // Evaluate on validation set
    const classifier = new DocumentClassifierML();
    classifier.loadArtifact(artifact);
    
    const valEvaluation = await evaluateDocumentClassifier(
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
  const bestArtifact = createArtifact(bestModel.weights, bestModel.intercept, vocabulary, idf, classLabels, featureNames, bestConfig, 0.1);
  const finalClassifier = new DocumentClassifierML();
  finalClassifier.loadArtifact(bestArtifact);
  
  const testEvaluation = await evaluateDocumentClassifier(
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
  const finalArtifact = createArtifact(bestModel.weights, bestModel.intercept, vocabulary, idf, classLabels, featureNames, bestConfig, 0.1);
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
  const outDir = './src/services/ml/artifacts';
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }
  const artifactPath = path.join(outDir, `carbon_document_classifier_gold_v3_${Date.now()}.json`);
  fs.writeFileSync(artifactPath, JSON.stringify(finalArtifact, null, 2));
  console.log(`\nModel saved to: ${artifactPath}`);
  
  // Also save as latest
  fs.writeFileSync('./src/services/ml/artifacts/carbon_document_classifier_latest.json', JSON.stringify(finalArtifact, null, 2));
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
    // Use the first activity's raw text as the document text, or reconstruct from document fields
    let description = '';
    if (ex.activities && ex.activities.length > 0) {
      description = ex.activities.map(a => a.rawText).join(' ');
    } else if (ex.document.rawText) {
      description = ex.document.rawText;
    } else {
      // Reconstruct from document fields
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

async function evaluateDocumentClassifier(
  classifier: DocumentClassifierML,
  testData: MLData,
  classLabels: string[]
): Promise<EvaluationResult> {
  const predictions: Array<{ trueLabel: string; predictedLabel: string; confidence: number; correct: boolean }> = [];
  const trueLabels: string[] = [];
  const predLabels: string[] = [];
  const confidences: number[] = [];
  
  for (let i = 0; i < testData.inputs.length; i++) {
    const result = await classifier.predict(testData.inputs[i]);
    const predicted = result.documentType;
    const trueLabel = testData.labels[i].documentType;
    const confidence = result.confidence;
    
    predictions.push({
      trueLabel,
      predictedLabel: predicted,
      confidence,
      correct: predicted === trueLabel,
    });
    
    trueLabels.push(trueLabel);
    predLabels.push(predicted);
    confidences.push(confidence);
  }
  
  // Compute metrics
  const uniqueLabels = [...new Set([...trueLabels, ...predLabels])];
  const labelToIdx = new Map(uniqueLabels.map((l, i) => [l, i]));
  const nClasses = uniqueLabels.length;
  
  // Confusion matrix
  const confusionMatrix = Array(nClasses).fill(0).map(() => Array(nClasses).fill(0));
  for (let i = 0; i < trueLabels.length; i++) {
    const ti = labelToIdx.get(trueLabels[i])!;
    const pi = labelToIdx.get(predLabels[i])!;
    confusionMatrix[ti][pi]++;
  }
  
  // Per-class metrics
  const perClassMetrics: EvaluationResult['perClassMetrics'] = {};
  for (const label of uniqueLabels) {
    const idx = labelToIdx.get(label)!;
    const tp = confusionMatrix[idx][idx];
    const fp = confusionMatrix.reduce((sum, row) => sum + row[idx], 0) - tp;
    const fn = confusionMatrix[idx].reduce((sum, val) => sum + val, 0) - tp;
    
    const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1 = precision + recall > 0 ? 2 * precision * recall / (precision + recall) : 0;
    const support = confusionMatrix[idx].reduce((sum, val) => sum + val, 0);
    
    perClassMetrics[label] = { precision, recall, f1, support };
  }
  
  // Overall metrics
  const accuracy = trueLabels.filter((t, i) => t === predLabels[i]).length / trueLabels.length;
  const macroF1 = Object.values(perClassMetrics).reduce((sum, m) => sum + m.f1, 0) / Object.keys(perClassMetrics).length;
  const microF1 = accuracy;
  
  const weightedF1 = Object.entries(perClassMetrics).reduce(
    (sum, [, m]) => sum + m.f1 * m.support, 0
  ) / trueLabels.length;
  
  // Classification report
  const report = generateClassificationReport(perClassMetrics, accuracy, macroF1, weightedF1);
  
  return {
    accuracy,
    macroF1,
    microF1,
    weightedF1,
    perClassMetrics,
    confusionMatrix,
    classificationReport: report,
  };
}

function generateClassificationReport(
  perClassMetrics: EvaluationResult['perClassMetrics'],
  accuracy: number,
  macroF1: number,
  weightedF1: number
): string {
  let report = 'Classification Report\n';
  report += '='.repeat(60) + '\n';
  report += `${'Class'.padEnd(30)} ${'Precision'.padStart(10)} ${'Recall'.padStart(10)} ${'F1'.padStart(10)} ${'Support'.padStart(10)}\n`;
  report += '-'.repeat(60) + '\n';
  
  for (const [label, metrics] of Object.entries(perClassMetrics)) {
    report += `${label.padEnd(30)} ${metrics.precision.toFixed(3).padStart(10)} ${metrics.recall.toFixed(3).padStart(10)} ${metrics.f1.toFixed(3).padStart(10)} ${metrics.support.toString().padStart(10)}\n`;
  }
  
  report += '-'.repeat(60) + '\n';
  report += `${'Accuracy'.padEnd(30)} ${accuracy.toFixed(3).padStart(10)} ${''.padStart(10)} ${macroF1.toFixed(3).padStart(10)} ${''.padStart(10)}\n`;
  report += `${'Macro F1'.padEnd(30)} ${''.padStart(10)} ${''.padStart(10)} ${macroF1.toFixed(3).padStart(10)} ${''.padStart(10)}\n`;
  report += `${'Weighted F1'.padEnd(30)} ${''.padStart(10)} ${''.padStart(10)} ${weightedF1.toFixed(3).padStart(10)} ${''.padStart(10)}\n`;
  
  return report;
}

function createArtifact(
  weights: number[][],
  intercept: number[],
  vocabulary: Map<string, number>,
  idf: number[],
  classLabels: string[],
  featureNames: string[],
  config: any,
  calibrationTemperature: number = 1.0
) {
  return {
    modelType: 'TF-IDF + Logistic Regression',
    version: '1.0.0',
    trainedAt: new Date().toISOString(),
    config: {
      C: config.C,
      maxIter: config.maxIter,
      learningRate: config.learningRate,
      tol: config.tol,
      randomSeed: config.randomSeed,
      ngramRange: [1, 2],
      maxFeatures: 5000,
      minDF: 1,
      maxDF: 0.95
    },
    weights,
    intercept,
    vocabulary: Array.from(vocabulary.entries()),
    idf,
    classLabels,
    featureNames,
    metadata: {
      dataset: 'Gold v3.0',
      artifactHash: '',
      evaluationMetrics: {},
      calibrationTemperature
    }
  };
}

main().catch(console.error);