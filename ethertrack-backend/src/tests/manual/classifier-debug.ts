import 'dotenv/config';
import { classifyDocument } from '../../services/ingestion/ai/documentClassifier';
import { EXAMPLES_BY_SPLIT } from '../../services/ai/benchmark/data/gold/gold-dataset-v3';

function buildDocText(example: any): string {
  const lines: string[] = [];
  lines.push(`${example.document.supplier || 'Unknown Supplier'}`);
  if (example.document.invoiceNumber) {
    lines.push(`Invoice: ${example.document.invoiceNumber}`);
  }
  if (example.document.documentDate) {
    lines.push(`Date: ${example.document.documentDate}`);
  }
  if (example.document.facility) {
    lines.push(`Facility: ${example.document.facility}`);
  }
  if (example.document.billingPeriodStart && example.document.billingPeriodEnd) {
    lines.push(`Billing Period: ${example.document.billingPeriodStart} - ${example.document.billingPeriodEnd}`);
  }
  lines.push('');
  for (const act of example.activities) {
    lines.push(act.rawText);
    lines.push('');
  }
  if (example.document.totalAmount) {
    lines.push(`Total Amount: ${example.document.totalAmount}`);
  }
  if (example.document.hasGST && example.document.invoiceNumber) {
    lines.push(`GSTIN: ${example.document.supplier}`);
  }
  return lines.join('\n');
}

async function runClassifierTest() {
  console.log('=== Classifier Confusion Matrix Test ===\n');
  
  const testExamples = EXAMPLES_BY_SPLIT.test;
  console.log(`Testing ${testExamples.length} examples from test split\n`);
  
  const confusion: Record<string, Record<string, number>> = {};
  const perClassStats: Record<string, { tp: number; fp: number; fn: number; support: number }> = {};
  
  for (const example of testExamples) {
    const docText = buildDocText(example);
    const goldType = example.document.documentType;
    
    const classification = classifyDocument(docText, 'application/pdf', {
      hasText: true,
      fileName: `${example.id}.pdf`
    });
    
    const predictedType = classification.documentType;
    const confidence = classification.confidence;
    const alternatives = classification.alternativeTypes;
    
    // Initialize confusion matrix
    if (!confusion[goldType]) confusion[goldType] = {};
    if (!confusion[goldType][predictedType]) confusion[goldType][predictedType] = 0;
    confusion[goldType][predictedType]++;
    
    // Per-class stats
    if (!perClassStats[goldType]) perClassStats[goldType] = { tp: 0, fp: 0, fn: 0, support: 0 };
    if (!perClassStats[predictedType]) perClassStats[predictedType] = { tp: 0, fp: 0, fn: 0, support: 0 };
    perClassStats[goldType].support++;
    
    if (goldType === predictedType) {
      perClassStats[goldType].tp++;
    } else {
      perClassStats[goldType].fn++;
      perClassStats[predictedType].fp++;
    }
    
    console.log(`${example.id} (${goldType}) → ${predictedType} (conf: ${confidence})${confidence < 0.5 ? ' ⚠️' : ''}`);
    if (alternatives.length > 0) {
      console.log(`  Alternatives: ${alternatives.map(a => `${a.documentType}(${a.confidence})`).join(', ')}`);
    }
    if (goldType !== predictedType) {
      console.log(`  ❌ MISCLASSIFIED`);
    }
  }
  
  console.log('\n=== CONFUSION MATRIX ===');
  const allTypes = new Set<string>();
  for (const example of testExamples) {
    allTypes.add(example.document.documentType);
  }
  const allTypesList = Array.from(allTypes).sort();
  
  // Header
  console.log('Gold\\Pred', allTypesList.join('\t'));
  for (const gold of allTypesList) {
    const row = [gold];
    for (const pred of allTypesList) {
      row.push((confusion[gold]?.[pred] || 0).toString());
    }
    console.log(row.join('\t'));
  }
  
  console.log('\n=== PER-CLASS METRICS ===');
  console.log('Type\t\tSupport\tTP\tFP\tFN\tPrecision\tRecall\tF1');
  for (const type of allTypesList) {
    const stats = perClassStats[type];
    const precision = stats.tp / (stats.tp + stats.fp) || 0;
    const recall = stats.tp / (stats.tp + stats.fn) || 0;
    const f1 = (2 * precision * recall) / (precision + recall) || 0;
    console.log(`${type}\t${stats.support}\t${stats.tp}\t${stats.fp}\t${stats.fn}\t${precision.toFixed(3)}\t\t${recall.toFixed(3)}\t${f1.toFixed(3)}`);
  }
  
  // Overall metrics
  let totalTp = 0, totalFp = 0, totalFn = 0, totalSupport = 0;
  for (const stats of Object.values(perClassStats)) {
    totalTp += stats.tp;
    totalFp += stats.fp;
    totalFn += stats.fn;
    totalSupport += stats.support;
  }
  const macroPrecision = Object.values(perClassStats).reduce((sum, s) => sum + (s.tp / (s.tp + s.fp) || 0), 0) / Object.keys(perClassStats).length;
  const macroRecall = Object.values(perClassStats).reduce((sum, s) => sum + (s.tp / (s.tp + s.fn) || 0), 0) / Object.keys(perClassStats).length;
  const macroF1 = Object.values(perClassStats).reduce((sum, s) => sum + (2 * (s.tp / (s.tp + s.fp) || 0) * (s.tp / (s.tp + s.fn) || 0) / ((s.tp / (s.tp + s.fp) || 0) + (s.tp / (s.tp + s.fn) || 0)) || 0), 0) / Object.keys(perClassStats).length;
  const microPrecision = totalTp / (totalTp + totalFp) || 0;
  const microRecall = totalTp / (totalTp + totalFn) || 0;
  const microF1 = (2 * microPrecision * microRecall) / (microPrecision + microRecall) || 0;
  
  console.log('\n=== OVERALL METRICS ===');
  console.log(`Accuracy: ${totalTp}/${totalSupport} = ${(totalTp/totalSupport*100).toFixed(1)}%`);
  console.log(`Macro Precision: ${(macroPrecision*100).toFixed(1)}%`);
  console.log(`Macro Recall: ${(macroRecall*100).toFixed(1)}%`);
  console.log(`Macro F1: ${(macroF1*100).toFixed(1)}%`);
  console.log(`Micro Precision: ${(microPrecision*100).toFixed(1)}%`);
  console.log(`Micro Recall: ${(microRecall*100).toFixed(1)}%`);
  console.log(`Micro F1: ${(microF1*100).toFixed(1)}%`);
}

runClassifierTest().catch(console.error);