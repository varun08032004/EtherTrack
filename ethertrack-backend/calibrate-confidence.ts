/**
 * Confidence Calibration for Document Classifier
 * 
 * Uses temperature scaling on validation set to calibrate prediction confidences.
 */

import { EXAMPLES_BY_SPLIT } from './src/services/ai/benchmark/data/gold/gold-dataset-v3';
import { DocumentClassifierML } from './src/services/ml/documentClassifierML';
import * as fs from 'fs';
import * as path from 'path';

interface MLExample {
  description: string;
  supplier?: string;
  documentContext?: string;
  unit?: string;
  documentType?: string;
  geography?: string;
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

function softmax(logits: number[], temperature: number = 1.0): number[] {
  const scaled = logits.map(l => l / temperature);
  const maxLogit = Math.max(...scaled);
  const expLogits = scaled.map(l => Math.exp(l - maxLogit));
  const sum = expLogits.reduce((a, b) => a + b, 0);
  return expLogits.map(e => e / sum);
}

function nllLoss(probs: number[], trueIdx: number): number {
  return -Math.log(probs[trueIdx] + 1e-15);
}

function ece(probsList: number[][], trueLabels: number[], nBins: number = 10): number {
  const bins: Array<{ conf: number; acc: number; count: number }> = Array(nBins).fill(0).map(() => ({ conf: 0, acc: 0, count: 0 }));
  
  for (let i = 0; i < probsList.length; i++) {
    const probs = probsList[i];
    const maxProb = Math.max(...probs);
    const predIdx = probs.indexOf(maxProb);
    const binIdx = Math.min(Math.floor(maxProb * nBins), nBins - 1);
    
    bins[binIdx].conf += maxProb;
    bins[binIdx].acc += predIdx === trueLabels[i] ? 1 : 0;
    bins[binIdx].count++;
  }
  
  let totalECE = 0;
  let totalCount = 0;
  for (const bin of bins) {
    if (bin.count > 0) {
      const avgConf = bin.conf / bin.count;
      const avgAcc = bin.acc / bin.count;
      totalECE += bin.count * Math.abs(avgAcc - avgConf);
      totalCount += bin.count;
    }
  }
  
  return totalCount > 0 ? totalECE / totalCount : 0;
}

function brierScore(probsList: number[][], trueLabels: number[]): number {
  let sum = 0;
  for (let i = 0; i < probsList.length; i++) {
    for (let j = 0; j < probsList[i].length; j++) {
      const target = j === trueLabels[i] ? 1 : 0;
      sum += Math.pow(probsList[i][j] - target, 2);
    }
  }
  return sum / probsList.length;
}

async function main() {
  console.log('=== Confidence Calibration (Temperature Scaling) ===\n');
  
  // Load trained model
  const artifactsDir = path.join(process.cwd(), 'src/services/ml/artifacts');
  const latestPath = path.join(artifactsDir, 'carbon_document_classifier_latest.json');
  
  const artifactData = fs.readFileSync(latestPath, 'utf-8');
  const artifact = JSON.parse(artifactData);
  
  const classifier = new DocumentClassifierML();
  classifier.loadArtifact(artifact);
  
  console.log('Model loaded');
  
  // Get validation examples
  const valExamples = EXAMPLES_BY_SPLIT.validation;
  const valInputs = convertGoldToMLFormat(valExamples);
  const valLabels = valExamples.map(ex => ex.document.documentType);
  const classLabels = artifact.classLabels;
  const labelToIdx = new Map(classLabels.map((l: string, i: number) => [l, i]));
  const valLabelIdx = valLabels.map(l => labelToIdx.get(l)!);
  
  console.log(`Validation examples: ${valInputs.length}`);
  
  // Get raw logits for validation set
  const valLogits: number[][] = [];
  const valProbs: number[][] = [];
  
  for (const input of valInputs) {
    // Get logits directly (bypass softmax)
    const features = await (classifier as any).vectorize(input);
    const logits = new Array(classLabels.length).fill(0);
    
    for (let c = 0; c < classLabels.length; c++) {
      let sum = artifact.intercept[c];
      for (let f = 0; f < artifact.featureNames.length; f++) {
        sum += artifact.weights[c * artifact.featureNames.length + f] * features[f];
      }
      logits[c] = sum;
    }
    
    valLogits.push(logits);
    valProbs.push(softmax(logits));
  }
  
  // Find optimal temperature using validation set
  console.log('\nSearching for optimal temperature...');
  
  let bestTemp = 1.0;
  let bestNLL = Infinity;
  
  for (let temp = 0.1; temp <= 5.0; temp += 0.1) {
    let totalNLL = 0;
    for (let i = 0; i < valLogits.length; i++) {
      const probs = softmax(valLogits[i], temp);
      totalNLL += nllLoss(probs, valLabelIdx[i]);
    }
    const avgNLL = totalNLL / valLogits.length;
    
    if (avgNLL < bestNLL) {
      bestNLL = avgNLL;
      bestTemp = temp;
    }
  }
  
  console.log(`Optimal temperature: ${bestTemp.toFixed(2)}`);
  console.log(`Best NLL: ${bestNLL.toFixed(4)}`);
  
  // Evaluate calibrated metrics
  const calibratedProbs = valLogits.map(l => softmax(l, bestTemp));
  const calibratedECE = ece(calibratedProbs, valLabelIdx);
  const calibratedBrier = brierScore(calibratedProbs, valLabelIdx);
  
  const uncalibratedECE = ece(valProbs, valLabelIdx);
  const uncalibratedBrier = brierScore(valProbs, valLabelIdx);
  
  console.log('\n=== Calibration Results ===');
  console.log(`Uncalibrated ECE: ${uncalibratedECE.toFixed(4)}`);
  console.log(`Calibrated ECE:   ${calibratedECE.toFixed(4)}`);
  console.log(`Uncalibrated Brier: ${uncalibratedBrier.toFixed(4)}`);
  console.log(`Calibrated Brier:   ${calibratedBrier.toFixed(4)}`);
  
  // Test on test set
  const testExamples = EXAMPLES_BY_SPLIT.test;
  const testInputs = convertGoldToMLFormat(testExamples);
  const testLabels = testExamples.map(ex => ex.document.documentType);
  const testLabelIdx = testLabels.map(l => labelToIdx.get(l)!);
  
  const testLogits: number[][] = [];
  for (const input of testInputs) {
    const features = await (classifier as any).vectorize(input);
    const logits = new Array(classLabels.length).fill(0);
    
    for (let c = 0; c < classLabels.length; c++) {
      let sum = artifact.intercept[c];
      for (let f = 0; f < artifact.featureNames.length; f++) {
        sum += artifact.weights[c * artifact.featureNames.length + f] * features[f];
      }
      logits[c] = sum;
    }
    testLogits.push(logits);
  }
  
  const testProbsUncal = testLogits.map(l => softmax(l));
  const testProbsCal = testLogits.map(l => softmax(l, bestTemp));
  
  const testECEUncal = ece(testProbsUncal, testLabelIdx);
  const testECECal = ece(testProbsCal, testLabelIdx);
  const testBrierUncal = brierScore(testProbsUncal, testLabelIdx);
  const testBrierCal = brierScore(testProbsCal, testLabelIdx);
  
  console.log('\n=== Test Set Calibration ===');
  console.log(`Uncalibrated ECE: ${testECEUncal.toFixed(4)}`);
  console.log(`Calibrated ECE:   ${testECECal.toFixed(4)}`);
  console.log(`Uncalibrated Brier: ${testBrierUncal.toFixed(4)}`);
  console.log(`Calibrated Brier:   ${testBrierCal.toFixed(4)}`);
  
  // Save calibration params
  const calibData = {
    temperature: bestTemp,
    validationNLL: bestNLL,
    validationECE: calibratedECE,
    validationBrier: calibratedBrier,
    testECE: testECECal,
    testBrier: testBrierCal,
    timestamp: new Date().toISOString(),
  };
  
  const calibPath = path.join(artifactsDir, 'calibration_temperature.json');
  fs.writeFileSync(calibPath, JSON.stringify(calibData, null, 2));
  console.log(`\nCalibration saved to: ${calibPath}`);
}

main().catch(console.error);