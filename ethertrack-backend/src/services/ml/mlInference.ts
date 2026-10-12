/**
 * ============================================================
 * ML INGESTION - INFERENCE ENGINE
 * ============================================================
 * 
 * Production ML inference with routing, fallback, and monitoring.
 * ============================================================
 */

import {
  MLModelInput,
  MLModelOutput,
  MLInferenceResult,
  MLInferenceRequest,
  MLInferenceResponse,
  MLInferenceEvent,
  MLModelType,
} from './mlTypes';
import { ActivityClassifierML } from './activityClassifierML';
import { mlModelRegistry } from './mlRegistry';
import { v4 as uuidv4 } from 'uuid';
import { createHash } from 'crypto';

export interface MLInferenceOptions {
  modelType: MLModelType;
  modelVersion?: string;
  returnAlternatives?: boolean;
  returnFeatureImportance?: boolean;
  fallbackToRules?: boolean;
  organizationId?: string;
  userId?: string;
}

export interface MLRouterDecision {
  route: 'ml' | 'rules' | 'llm' | 'human_review';
  reason: string;
  mlConfidence?: number;
  estimatedLatencyMs: number;
}

export class MLInferenceEngine {
  private classifiers: Map<MLModelType, ActivityClassifierML> = new Map();
  private initialized = false;
  private defaultThreshold = 0.7;

  async initialize(): Promise<void> {
    if (this.initialized) return;
    
    // Load models from registry
    await mlModelRegistry.loadFromDatabase();
    
    // Initialize classifiers for each model type
    for (const modelType of ['activity_classification', 'anomaly_detection', 'unit_normalization'] as MLModelType[]) {
      const classifier = await mlModelRegistry.loadModelForInference(modelType);
      if (classifier) {
        this.classifiers.set(modelType, classifier);
      }
    }
    
    // Ensure activity classifier is always available
    if (!this.classifiers.has('activity_classification')) {
      const classifier = new ActivityClassifierML();
      await classifier.initialize();
      this.classifiers.set('activity_classification', classifier);
    }
    
    this.initialized = true;
    console.log('[MLInferenceEngine] Initialized with models:', Array.from(this.classifiers.keys()));
  }

  /**
   * Run ML inference on input
   */
  async infer(input: MLModelInput, options: MLInferenceOptions = { modelType: 'activity_classification' }): Promise<MLInferenceResponse> {
    if (!this.initialized) {
      await this.initialize();
    }
    
    const requestId = uuidv4();
    const startTime = Date.now();
    
    const classifier = this.classifiers.get(options.modelType);
    if (!classifier) {
      throw new Error(`No classifier available for ${options.modelType}`);
    }
    
    try {
      const result = await classifier.predict(input);
      const latencyMs = Date.now() - startTime;
      
      // Check confidence threshold
      let route: MLRouterDecision['route'] = 'ml';
      if (result.output.confidence < this.defaultThreshold && options.fallbackToRules) {
        route = 'rules';
      }
      
      // Create inference event for logging
      const event: MLInferenceEvent = {
        id: uuidv4(),
        modelId: `${result.metadata.modelName}_${result.metadata.modelVersion}`,
        modelName: result.metadata.modelName,
        modelVersion: result.metadata.modelVersion,
        organizationId: options.organizationId || '',
        userId: options.userId,
        requestId,
        inputHash: this.hashInput(input),
        output: result.output,
        latencyMs,
        confidence: result.output.confidence,
        timestamp: new Date().toISOString(),
        status: 'success',
      };
      
      // Record inference
      await mlModelRegistry.recordInference(event);
      
      return {
        result,
        requestId,
      };
    } catch (error) {
      const latencyMs = Date.now() - startTime;
      
      const event: MLInferenceEvent = {
        id: uuidv4(),
        modelId: options.modelVersion || 'unknown',
        modelName: options.modelType,
        modelVersion: options.modelVersion || 'unknown',
        organizationId: options.organizationId || '',
        userId: options.userId,
        requestId,
        inputHash: this.hashInput(input),
        output: { predictedActivity: '', scope: 1, category: '', confidence: 0, alternatives: [] },
        latencyMs,
        confidence: 0,
        timestamp: new Date().toISOString(),
        status: 'error',
        errorCode: error instanceof Error ? error.message : 'UNKNOWN_ERROR',
      };
      
      await mlModelRegistry.recordInference(event);
      
      throw error;
    }
  }

  /**
   * Route decision logic: determine if ML should handle this input
   */
  getRoutingDecision(input: MLModelInput): MLRouterDecision {
    // High confidence deterministic cases
    const deterministicPatterns = [
      /^\d+\.?\d*\s*kWh$/i,
      /^\d+\.?\d*\s*L$/i,
      /^\d+\.?\d*\s*kg$/i,
    ];
    
    const text = `${input.description} ${input.supplier || ''} ${input.unit || ''}`.toLowerCase();
    
    // Check if input matches simple structured patterns
    const isSimpleStructured = deterministicPatterns.some(p => p.test(text.trim())) ||
                               (input.quantity !== undefined && input.unit && 
                                ['kWh', 'L', 'kg', 'tonne', 'SCM', 'km'].includes(input.unit));
    
    if (isSimpleStructured && input.description.length < 50) {
      return {
        route: 'rules',
        reason: 'Simple structured input - deterministic processing sufficient',
        estimatedLatencyMs: 10,
      };
    }
    
    // Check for ambiguous or complex cases
    const ambiguousKeywords = ['mixed', 'multiple', 'various', 'assorted', 'combined', 'unknown', 'misc'];
    const isAmbiguous = ambiguousKeywords.some(k => text.includes(k));
    
    if (isAmbiguous) {
      return {
        route: 'llm',
        reason: 'Ambiguous input - requires LLM for context understanding',
        estimatedLatencyMs: 2000,
      };
    }
    
    // Default to ML
    return {
      route: 'ml',
      reason: 'Standard input - ML classification appropriate',
      estimatedLatencyMs: 50,
    };
  }

  /**
   * Batch inference for multiple inputs
   */
  async inferBatch(
    inputs: MLModelInput[],
    options: MLInferenceOptions = { modelType: 'activity_classification' }
  ): Promise<MLInferenceResponse[]> {
    const results: MLInferenceResponse[] = [];
    
    for (const input of inputs) {
      try {
        const result = await this.infer(input, options);
        results.push(result);
      } catch (error) {
        results.push({
          result: {
            output: { predictedActivity: '', scope: 1, category: '', confidence: 0, alternatives: [] },
            metadata: { modelName: '', modelVersion: '', modelType: options.modelType, taskType: 'classification', trainingDatasetVersion: '', featureVersion: '', trainingTimestamp: '', evaluationMetrics: { accuracy: 0, macroF1: 0, perClassF1: {} }, artifactHash: '', hyperparameters: {}, trainingExamples: 0, validationExamples: 0, classes: [] },
            inferenceTimestamp: new Date().toISOString(),
            latencyMs: 0,
            modelVersion: '',
          },
          requestId: uuidv4(),
        });
      }
    }
    
    return results;
  }

  /**
   * Get model health status
   */
  getHealth(): { modelType: string; ready: boolean; metadata?: any }[] {
    return Array.from(this.classifiers.entries()).map(([type, classifier]) => ({
      modelType: type,
      ready: classifier.isReady(),
      metadata: classifier.getMetadata(),
    }));
  }

  /**
   * Update confidence threshold for routing
   */
  setConfidenceThreshold(threshold: number): void {
    this.defaultThreshold = Math.max(0, Math.min(1, threshold));
  }

  private hashInput(input: MLModelInput): string {
    const hash = createHash('sha256');
    hash.update(JSON.stringify({
      description: input.description,
      supplier: input.supplier,
      unit: input.unit,
      quantity: input.quantity,
      documentType: input.documentType,
    }));
    return hash.digest('hex').substring(0, 16);
  }
}

export const mlInferenceEngine = new MLInferenceEngine();