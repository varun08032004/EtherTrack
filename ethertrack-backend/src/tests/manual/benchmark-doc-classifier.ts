import 'dotenv/config';
import { DocumentClassifierML } from '../../services/ml/documentClassifierML';
import { EXAMPLES_BY_SPLIT } from '../../services/ai/benchmark/data/gold/gold-dataset-v3';
import * as fs from 'fs';
import * as path from 'path';

async function main() {
  console.log('=== Document Classifier Benchmark (ML Only) ===\n');

  // Load the trained artifact
  const latestPath = path.join(process.cwd(), 'src/services/ml/artifacts/carbon_document_classifier_latest.json');
  const artifactData = fs.readFileSync(latestPath, 'utf-8');
  const artifact = JSON.parse(artifactData);

  const classifier = new DocumentClassifierML();
  classifier.loadArtifact(artifact);

  console.log('Classes:', artifact.classLabels);
  console.log('Vocabulary size:', artifact.vocabulary.length);
  console.log('');

  // Test on all splits
  for (const splitName of ['train', 'validation', 'test'] as const) {
    const examples = EXAMPLES_BY_SPLIT[splitName];
    console.log(`--- ${splitName.toUpperCase()} split: ${examples.length} examples ---`);

    let correct = 0;
    const perClass: Record<string, { correct: number; total: number }> = {};

    for (const ex of examples) {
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
      const match = predicted === expected;

      if (match) correct++;

      if (!perClass[expected]) perClass[expected] = { correct: 0, total: 0 };
      perClass[expected].total++;
      if (match) perClass[expected].correct++;

      if (!match) {
        console.log(`  ❌ ${ex.id}: expected=${expected}, predicted=${predicted}, conf=${result.confidence.toFixed(3)}`);
      }
    }

    const accuracy = (correct / examples.length * 100).toFixed(1);
    console.log(`  Accuracy: ${accuracy}% (${correct}/${examples.length})`);
    console.log('');
  }

  // Test on holdout (never seen)
  const holdoutExamples = EXAMPLES_BY_SPLIT.holdout;
  if (holdoutExamples.length > 0) {
    console.log(`--- HOLDOUT split: ${holdoutExamples.length} examples (never used in training) ---`);
    let correct = 0;
    for (const ex of holdoutExamples) {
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
      if (predicted === expected) correct++;
      console.log(`  ${predicted === expected ? '✅' : '❌'} ${ex.id}: expected=${expected}, predicted=${predicted}, conf=${result.confidence.toFixed(3)}`);
    }
    console.log(`  Holdout Accuracy: ${(correct / holdoutExamples.length * 100).toFixed(1)}%`);
  }

  // Overall summary
  const allExamples = [
    ...EXAMPLES_BY_SPLIT.train,
    ...EXAMPLES_BY_SPLIT.validation,
    ...EXAMPLES_BY_SPLIT.test,
  ];
  let totalCorrect = 0;
  for (const ex of allExamples) {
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
    if (result.documentType === ex.document.documentType) totalCorrect++;
  }
  console.log(`\n=== SUMMARY ===`);
  console.log(`Train+Val+Test (${allExamples.length} examples): ${(totalCorrect / allExamples.length * 100).toFixed(1)}% accuracy`);
}

main().catch(console.error);