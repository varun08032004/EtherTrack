import 'dotenv/config';
import { DocumentClassifierML } from '../../services/ml/documentClassifierML';
import { EXAMPLES_BY_SPLIT } from '../../services/ai/benchmark/data/gold/gold-dataset-v3';
import * as fs from 'fs';
import * as path from 'path';

function softmax(logits: number[], temperature: number): number[] {
  const scaled = logits.map(l => l / temperature);
  const maxLogit = Math.max(...scaled);
  const exps = scaled.map(l => Math.exp(l - maxLogit));
  const sumExps = exps.reduce((a, b) => a + b, 0);
  return exps.map(e => e / sumExps);
}

function computeECE(confidences: number[], accuracies: number[], nBins: number = 10): number {
  const binBoundaries = Array.from({ length: nBins + 1 }, (_, i) => i / nBins);
  let ece = 0;
  let total = confidences.length;
  
  for (let i = 0; i < nBins; i++) {
    const binLow = binBoundaries[i];
    const binHigh = binBoundaries[i + 1];
    const inBin = confidences
      .map((c, idx) => ({ conf: c, acc: accuracies[idx] }))
      .filter(x => x.conf >= binLow && x.conf < binHigh);
    
    if (inBin.length > 0) {
      const avgConf = inBin.reduce((s, x) => s + x.conf, 0) / inBin.length;
      const avgAcc = inBin.reduce((s, x) => s + x.acc, 0) / inBin.length;
      ece += (inBin.length / total) * Math.abs(avgConf - avgAcc);
    }
  }
  return ece;
}

function computeBrierScore(confidences: number[], accuracies: number[]): number {
  return confidences.reduce((sum, c, i) => sum + Math.pow(c - accuracies[i], 2), 0) / confidences.length;
}

async function main() {
  console.log('=== Confidence Calibration (Temperature Scaling) ===\n');

  const latestPath = path.join(process.cwd(), 'src/services/ml/artifacts/carbon_document_classifier_latest.json');
  const artifactData = fs.readFileSync(latestPath, 'utf-8');
  const artifact = JSON.parse(artifactData);

  const classifier = new DocumentClassifierML();
  classifier.loadArtifact(artifact);

  // Get validation set predictions - we need raw logits
  // The DocumentClassifierML doesn't expose logits directly, but we can extract them
  // by looking at the internal weights
  
  const valExamples = EXAMPLES_BY_SPLIT.validation;
  console.log(`Validation examples: ${valExamples.length}`);

  const valResults: Array<{ trueLabel: string; logits: number[]; confidence: number; correct: boolean }> = [];

  for (const ex of valExamples) {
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

    // Get raw logits from the classifier
    // We need to access the internal predict method that returns logits
    const result = await classifier.predictWithLogits(input);
    valResults.push({
      trueLabel: ex.document.documentType,
      logits: result.logits,
      confidence: result.confidence,
      correct: result.documentType === ex.document.documentType,
    });
  }

  // Find optimal temperature by minimizing NLL on validation set
  const classLabels = artifact.classLabels;
  const labelToIdx = new Map(classLabels.map((l: string, i: number) => [l, i]));

  console.log('\n--- Temperature Scaling Search ---');
  let bestT = 1.0;
  let bestNLL = Infinity;
  let bestECE = Infinity;
  let bestBrier = Infinity;

  for (const T of [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.2, 1.5, 2.0, 3.0, 5.0]) {
    let nll = 0;
    const confidences: number[] = [];
    const accuracies: number[] = [];
    
    for (const r of valResults) {
      const probs = softmax(r.logits, T);
      const trueIdx = labelToIdx.get(r.trueLabel)!;
      const trueProb = probs[trueIdx];
      nll -= Math.log(Math.max(trueProb, 1e-15));
      confidences.push(Math.max(...probs));
      accuracies.push(r.correct ? 1 : 0);
    }
    
    const ece = computeECE(confidences, accuracies);
    const brier = computeBrierScore(confidences, accuracies);
    const avgNLL = nll / valResults.length;
    
    console.log(`  T=${T.toFixed(1)}: NLL=${avgNLL.toFixed(4)}, ECE=${ece.toFixed(4)}, Brier=${brier.toFixed(4)}`);
    
    if (avgNLL < bestNLL) {
      bestNLL = avgNLL;
      bestT = T;
      bestECE = ece;
      bestBrier = brier;
    }
  }

  console.log(`\n--- Best Temperature: T = ${bestT} ---`);
  console.log(`NLL: ${bestNLL.toFixed(4)}`);
  console.log(`ECE: ${bestECE.toFixed(4)}`);
  console.log(`Brier: ${bestBrier.toFixed(4)}`);

  // Evaluate on test set with best temperature
  const testExamples = EXAMPLES_BY_SPLIT.test;
  console.log(`\nTest examples: ${testExamples.length}`);
  
  const testResults: Array<{ trueLabel: string; logits: number[]; confidence: number; correct: boolean }> = [];
  
  for (const ex of testExamples) {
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

    const result = await classifier.predictWithLogits(input);
    testResults.push({
      trueLabel: ex.document.documentType,
      logits: result.logits,
      confidence: result.confidence,
      correct: result.documentType === ex.document.documentType,
    });
  }

  const testConfidences: number[] = [];
  const testAccuracies: number[] = [];
  let testCorrect = 0;
  
  for (const r of testResults) {
    const probs = softmax(r.logits, bestT);
    const conf = Math.max(...probs);
    testConfidences.push(conf);
    testAccuracies.push(r.correct ? 1 : 0);
    if (r.correct) testCorrect++;
  }
  
  const testECE = computeECE(testConfidences, testAccuracies);
  const testBrier = computeBrierScore(testConfidences, testAccuracies);
  const testAccuracy = testCorrect / testExamples.length;
  
  console.log(`\n--- Test Set (Calibrated T=${bestT}) ---`);
  console.log(`Accuracy: ${(testAccuracy * 100).toFixed(1)}% (${testCorrect}/${testExamples.length})`);
  console.log(`ECE: ${testECE.toFixed(4)}`);
  console.log(`Brier: ${testBrier.toFixed(4)}`);
  
  // Confidence distribution
  console.log('\n--- Calibrated Confidence Distribution (Test) ---');
  const confBuckets = Array.from({ length: 10 }, (_, i) => ({ low: i * 0.1, high: (i + 1) * 0.1, count: 0, correct: 0 }));
  for (const r of testResults) {
    const probs = softmax(r.logits, bestT);
    const conf = Math.max(...probs);
    const bucketIdx = Math.min(Math.floor(conf * 10), 9);
    confBuckets[bucketIdx].count++;
    if (r.correct) confBuckets[bucketIdx].correct++;
  }
  for (const b of confBuckets) {
    if (b.count > 0) {
      const acc = b.correct / b.count;
      const avgConf = (b.low + b.high) / 2;
      console.log(`  [${b.low.toFixed(1)}-${b.high.toFixed(1)}): ${b.count} samples, avg_conf=${avgConf.toFixed(2)}, accuracy=${acc.toFixed(2)}`);
    }
  }

  // Update artifact with calibration temperature
  artifact.metadata.calibrationTemperature = bestT;
  artifact.metadata.evaluationMetrics = artifact.metadata.evaluationMetrics || {};
  artifact.metadata.evaluationMetrics.calibratedECE = testECE;
  artifact.metadata.evaluationMetrics.calibratedBrier = testBrier;
  artifact.metadata.evaluationMetrics.calibrationNLL = bestNLL;
  artifact.metadata.evaluationMetrics.calibrated = true;

  fs.writeFileSync(latestPath, JSON.stringify(artifact, null, 2));
  console.log('\n✅ Artifact updated with calibration temperature:', bestT);
}

main().catch(console.error);