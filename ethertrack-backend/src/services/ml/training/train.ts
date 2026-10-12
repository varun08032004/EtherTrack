import { MLTrainingPipeline } from './trainer';
import { MLTrainingConfig } from './trainer';
import { DatasetLoader } from './trainer';
import { safeQuery as query } from '../../../db/pool';
import { MLModelRegistry } from '../mlRegistry';

async function main() {
  console.log('[ML Training] Starting training pipeline...\n');

  // Check if we should use existing dataset or synthetic
  const useSynthetic = process.env.ML_USE_SYNTHETIC !== 'false';
  console.log(`[ML Training] Using ${useSynthetic ? 'synthetic + real' : 'real only'} dataset`);

  // Configuration
  const config: MLTrainingConfig = {
    modelName: 'carbon_activity_classifier',
    modelVersion: `v${Date.now()}`,
    modelType: 'activity_classification',
    algorithm: 'tfidf_logistic',
    hyperparameters: {
      C: 1.0,
      maxIter: 200,
      learningRate: 0.01,
      tol: 1e-4,
      randomSeed: 42,
    },
    trainTestSplit: 0.8,
    crossValidationFolds: 5,
    randomSeed: 42,
    featureConfig: {
      useTFIDF: true,
      ngramRange: [1, 2],
      maxFeatures: 5000,
      minDF: 2,
      maxDF: 0.95,
      useSupplierFeatures: true,
      useUnitFeatures: true,
      useQuantityFeatures: true,
      useContextFeatures: true,
    },
  };

  // Run training
  const pipeline = new MLTrainingPipeline();
  const result = await pipeline.runTraining(config);

  console.log('\n[ML Training] Training completed!');
  console.log(`  Model: ${result.model.modelName}@${result.model.modelVersion}`);
  console.log(`  Accuracy: ${(result.trainingMetrics.validationAccuracy * 100).toFixed(2)}%`);
  console.log(`  Macro F1: ${(result.trainingMetrics.validationF1 * 100).toFixed(2)}%`);
  console.log(`  Training time: ${(result.trainingDurationMs / 1000).toFixed(1)}s`);
  console.log(`  Training examples: ${result.model.trainingExamples}`);
  console.log(`  Validation examples: ${result.model.validationExamples}`);
  console.log(`  Artifact hash: ${result.model.artifactHash}`);

  // Persist model to registry
  console.log('\n[ML Training] Registering model...');
  const registry = new MLModelRegistry();
  await registry.loadFromDatabase();

  const modelId = await registry.registerModel(
    result.model,
    // We need to deserialize the artifact
    JSON.parse(new TextDecoder().decode(result.modelArtifact)),
    'system'
  );

  console.log(`[ML Training] Model registered: ${modelId}`);

  // Deploy the model
  await registry.deployModel(modelId);
  console.log(`[ML Training] Model deployed: ${modelId}`);

  console.log('\n[ML Training] Done!');
  process.exit(0);
}

main().catch(err => {
  console.error('[ML Training] Error:', err);
  process.exit(1);
});