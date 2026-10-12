import { ActivityClassifierML } from '../activityClassifierML';
import { DatasetLoader } from './trainer';
import { Evaluator } from './trainer';
import { MLModelRegistry } from '../mlRegistry';
import { safeQuery as query } from '../../../db/pool';

async function main() {
  console.log('[ML Evaluation] Starting evaluation...\n');

  // Load the active model from registry
  const registry = new MLModelRegistry();
  await registry.loadFromDatabase();

  const activeModel = registry.getActiveModel('activity_classification');
  if (!activeModel) {
    console.error('[ML Evaluation] No active model found. Run ml:train first.');
    process.exit(1);
  }

  console.log(`[ML Evaluation] Evaluating model: ${activeModel.modelName}@${activeModel.modelVersion}`);

  // Load model into classifier
  const classifier = new ActivityClassifierML();
  await classifier.initialize();

  // Load test dataset
  const dataset = await DatasetLoader.loadActivityClassificationDataset({ 
    version: 'v1.0.0',
    includeSynthetic: true,
  });

  console.log(`[ML Evaluation] Dataset loaded: ${dataset.inputs.length} examples`);

  // Split for evaluation (use 20% as test)
  const splitIdx = Math.floor(dataset.inputs.length * 0.8);
  const testInputs = dataset.inputs.slice(splitIdx);
  const testLabels = dataset.labels.slice(splitIdx);

  console.log(`[ML Evaluation] Test set: ${testInputs.length} examples`);

  // Run evaluation
  const evaluation = Evaluator.evaluate(classifier, { inputs: testInputs, labels: testLabels }, classifier.getMetadata()?.classes || []);

  console.log('\n[ML Evaluation] Results:');
  console.log(`  Accuracy: ${(evaluation.accuracy * 100).toFixed(2)}%`);
  console.log(`  Macro F1: ${(evaluation.macroF1 * 100).toFixed(2)}%`);
  console.log(`  Micro F1: ${(evaluation.microF1 * 100).toFixed(2)}%`);
  console.log(`  Weighted F1: ${(evaluation.weightedF1 * 100).toFixed(2)}%`);

  console.log('\n[ML Evaluation] Per-class metrics:');
  for (const [cls, metrics] of Object.entries(evaluation.perClassMetrics)) {
    console.log(`  ${cls}: P=${(metrics.precision*100).toFixed(1)}% R=${(metrics.recall*100).toFixed(1)}% F1=${(metrics.f1*100).toFixed(1)}% (support: ${metrics.support})`);
  }

  console.log('\n[ML Evaluation] Confusion Matrix:');
  const classes = Object.keys(evaluation.perClassMetrics);
  console.log('  ' + classes.map(c => c.substring(0, 8).padEnd(8)).join(' '));
  for (let i = 0; i < evaluation.confusionMatrix.length; i++) {
    console.log(`  ${classes[i].substring(0, 8).padEnd(8)} ${evaluation.confusionMatrix[i].map(v => v.toString().padStart(8)).join(' ')}`);
  }

  console.log('\n[ML Evaluation] Sample predictions:');
  for (let i = 0; i < Math.min(10, evaluation.predictions.length); i++) {
    const p = evaluation.predictions[i];
    console.log(`  ${p.correct ? '✅' : '❌'} ${p.trueLabel} → ${p.predictedLabel} (conf: ${(p.confidence*100).toFixed(1)}%)`);
  }

  // Persist evaluation results
  console.log('\n[ML Evaluation] Persisting evaluation...');
  await query(
    `INSERT INTO ml_evaluation_runs (
      model_id, dataset_version, evaluation_config, metrics, predictions, evaluated_at, evaluated_by
    ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      `${activeModel.modelName}_${activeModel.modelVersion}`,
      'v1.0.0',
      JSON.stringify({ split: 'test', testSize: testInputs.length }),
      JSON.stringify({
        accuracy: evaluation.accuracy,
        macroF1: evaluation.macroF1,
        microF1: evaluation.microF1,
        weightedF1: evaluation.weightedF1,
        perClassMetrics: evaluation.perClassMetrics,
        confusionMatrix: evaluation.confusionMatrix,
      }),
      JSON.stringify(evaluation.predictions.slice(0, 100)), // Store first 100 predictions
      new Date().toISOString(),
      'system'
    ]
  );

  console.log('[ML Evaluation] Evaluation persisted to database!');
  process.exit(0);
}

main().catch(err => {
  console.error('[ML Evaluation] Error:', err);
  process.exit(1);
});