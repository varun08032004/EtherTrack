/**
 * ============================================================
 * ML INGESTION - CANONICAL CONTRACTS
 * ============================================================
 * 
 * Type definitions for ML-based activity classification.
 * Real trained model with learned parameters.
 * ============================================================
 */

export type MLModelType = 'activity_classification' | 'anomaly_detection' | 'unit_normalization';

export type MLTaskType = 'classification' | 'regression' | 'clustering';

export interface MLFeatureVector {
  features: number[];
  featureNames: string[];
  metadata?: Record<string, unknown>;
}

export interface MLModelInput {
  description: string;
  supplier?: string;
  documentContext?: string;
  unit?: string;
  quantity?: number;
  documentType?: string;
  geography?: string;
  rawText?: string;
}

export interface MLModelOutput {
  predictedActivity: string;
  scope: 1 | 2 | 3;
  category: string;
  confidence: number;
  alternatives: Array<{ activity: string; confidence: number }>;
  featureImportance?: Record<string, number>;
}

export interface MLModelMetadata {
  modelName: string;
  modelVersion: string;
  modelType: MLModelType;
  taskType: MLTaskType;
  trainingDatasetVersion: string;
  featureVersion: string;
  trainingTimestamp: string;
  evaluationMetrics: {
    accuracy: number;
    macroF1: number;
    perClassF1: Record<string, number>;
    confusionMatrix?: number[][];
  };
  artifactHash: string;
  hyperparameters: Record<string, unknown>;
  trainingExamples: number;
  validationExamples: number;
  classes: string[];
}

export interface MLInferenceResult {
  output: MLModelOutput;
  metadata: MLModelMetadata;
  inferenceTimestamp: string;
  latencyMs: number;
  modelVersion: string;
}

export interface MLTrainingData {
  inputs: MLModelInput[];
  labels: {
    activity: string;
    scope: 1 | 2 | 3;
    category: string;
  }[];
}

export interface MLTrainingConfig {
  modelName: string;
  modelType: MLModelType;
  algorithm: 'logistic_regression' | 'random_forest' | 'gradient_boosting' | 'neural_network' | 'tfidf_logistic';
  hyperparameters: Record<string, unknown>;
  trainTestSplit: number;
  crossValidationFolds: number;
  randomSeed: number;
  featureConfig: {
    useTFIDF: boolean;
    ngramRange: [number, number];
    maxFeatures: number;
    minDF: number;
    maxDF: number;
    useSupplierFeatures: boolean;
    useUnitFeatures: boolean;
    useQuantityFeatures: boolean;
    useContextFeatures: boolean;
  };
}

export interface MLTrainingResult {
  model: MLModelMetadata;
  trainingMetrics: {
    trainAccuracy: number;
    validationAccuracy: number;
    trainF1: number;
    validationF1: number;
    perClassMetrics: Record<string, { precision: number; recall: number; f1: number }>;
  };
  modelArtifact: Uint8Array;
  trainingDurationMs: number;
}

export interface MLEvaluationResult {
  accuracy: number;
  macroF1: number;
  microF1: number;
  weightedF1: number;
  perClassMetrics: Record<string, { precision: number; recall: number; f1: number; support: number }>;
  confusionMatrix: number[][];
  classificationReport: string;
  predictions: Array<{
    input: MLModelInput;
    trueLabel: string;
    predictedLabel: string;
    confidence: number;
    correct: boolean;
  }>;
}

export interface MLModelArtifact {
  metadata: MLModelMetadata;
  weights: Float32Array;
  intercept: Float32Array;
  vocabulary: string[];
  idf: Float32Array;
  classLabels: string[];
  featureNames: string[];
  scalerMean?: Float32Array;
  scalerScale?: Float32Array;
}

export interface MLInferenceRequest {
  input: MLModelInput;
  modelVersion?: string;
  returnAlternatives?: boolean;
  returnFeatureImportance?: boolean;
}

export interface MLInferenceResponse {
  result: MLInferenceResult;
  requestId: string;
}

export interface MLModelRegistryEntry {
  id: string;
  modelName: string;
  modelVersion: string;
  modelType: MLModelType;
  status: 'training' | 'ready' | 'deployed' | 'archived' | 'failed';
  metadata: MLModelMetadata;
  artifactPath: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  deployedAt?: string;
  archivedAt?: string;
}

export interface MLInferenceEvent {
  id: string;
  modelId: string;
  modelName: string;
  modelVersion: string;
  organizationId: string;
  userId?: string;
  requestId: string;
  inputHash: string;
  output: MLModelOutput;
  latencyMs: number;
  confidence: number;
  timestamp: string;
  status: 'success' | 'error';
  errorCode?: string;
}

export interface MLTrainingEvent {
  id: string;
  modelName: string;
  modelVersion: string;
  modelType: MLModelType;
  trainingDatasetVersion: string;
  trainingConfig: MLTrainingConfig;
  status: 'started' | 'completed' | 'failed';
  trainingMetrics?: MLTrainingResult['trainingMetrics'];
  error?: string;
  startedAt: string;
  completedAt?: string;
  triggeredBy: string;
}