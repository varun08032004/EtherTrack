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

async function main() {
  console.log('=== Document Classifier Benchmark on Gold v3 Test Split ===\n');
  
  // Load trained model
  const artifactsDir = path.join(process.cwd(), 'src/services/ml/artifacts');
  const latestPath = path.join(artifactsDir, 'carbon_document_classifier_latest.json');
  
  const artifactData = fs.readFileSync(latestPath, 'utf-8');
  const artifact = JSON.parse(artifactData);
  
  const classifier = new DocumentClassifierML();
  classifier.loadArtifact(artifact);
  
  console.log('Model loaded:', artifact.metadata?.dataset, 'Vocab size:', artifact.vocabulary?.length);
  
  // Get test examples
  const testExamples = EXAMPLES_BY_SPLIT.test;
  console.log(`Test examples: ${testExamples.length}`);
  
  // Convert to ML format
  const testInputs = convertGoldToMLFormat(testExamples);
  const testLabels = testExamples.map(ex => ex.document.documentType);
  
  // Evaluate
  let correct = 0;
  const perClass: Record<string, { correct: number; total: number }> = {};
  
  for (let i = 0; i < testInputs.length; i++) {
    const result = await classifier.predict(testInputs[i]);
    const trueLabel = testLabels[i];
    const predLabel = result.documentType;
    const isCorrect = predLabel === trueLabel;
    
    if (isCorrect) correct++;
    
    if (!perClass[trueLabel]) perClass[trueLabel] = { correct: 0, total: 0 };
    perClass[trueLabel].total++;
    if (isCorrect) perClass[trueLabel].correct++;
    
    const status = isCorrect ? '✓' : '✗';
    console.log(`  ${status} ${trueLabel.padEnd(25)} -> ${predLabel.padEnd(25)} (conf: ${result.confidence.toFixed(3)})`);
  }
  
  const accuracy = correct / testInputs.length;
  console.log(`\nOverall Accuracy: ${(accuracy * 100).toFixed(2)}% (${correct}/${testInputs.length})`);
  
  console.log('\nPer-class accuracy:');
  for (const [cls, stats] of Object.entries(perClass)) {
    const acc = stats.correct / stats.total;
    console.log(`  ${cls.padEnd(25)}: ${(acc * 100).toFixed(2)}% (${stats.correct}/${stats.total})`);
  }
  
  // Macro F1
  const macroF1 = Object.values(perClass).reduce((sum, s) => sum + (s.correct / s.total), 0) / Object.keys(perClass).length;
  console.log(`\nMacro F1: ${(macroF1 * 100).toFixed(2)}%`);
}

main().catch(console.error);