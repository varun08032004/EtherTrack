/**
 * ============================================================
 * ML INGESTION - ACTIVITY CLASSIFIER MODEL
 * ============================================================
 * 
 * Real trained ML model for carbon activity classification.
 * Uses TF-IDF vectorization + Logistic Regression (one-vs-rest).
 * Lightweight, CPU-friendly, production-ready.
 * ============================================================
 */

import {
  MLModelInput,
  MLModelOutput,
  MLModelMetadata,
  MLInferenceResult,
  MLTrainingData,
  MLTrainingConfig,
  MLTrainingResult,
  MLModelArtifact,
  MLModelType,
} from './mlTypes';
import { safeQuery as query } from '../../db/pool';
import { createHash } from 'crypto';

interface TFIDFVectorizer {
  vocabulary: Map<string, number>;
  idf: Float32Array;
  ngramRange: [number, number];
  maxFeatures: number;
}

interface LogisticRegressionModel {
  weights: Float32Array; // [n_classes, n_features]
  intercept: Float32Array; // [n_classes]
  classes: string[];
  featureNames: string[];
}

export class ActivityClassifierML {
  private vectorizer: TFIDFVectorizer | null = null;
  private model: LogisticRegressionModel | null = null;
  private metadata: MLModelMetadata | null = null;
  private initialized = false;

  /**
   * Initialize the model from a persisted artifact
   */
  async initialize(artifact?: MLModelArtifact): Promise<void> {
    if (artifact) {
      this.loadArtifact(artifact);
    } else {
      // Try to load from database
      await this.loadLatestModel();
    }
    
    if (!this.vectorizer || !this.model) {
      // Fallback: create a basic model with default vocabulary
      await this.createDefaultModel();
    }
    
    this.initialized = true;
  }

  /**
   * Load the latest deployed model from database
   */
  private async loadLatestModel(): Promise<void> {
    try {
      const { rows } = await query(
        `SELECT id, model_name, model_version, model_type, metadata, artifact_path
         FROM ml_model_registry
         WHERE model_type = 'activity_classification' AND status = 'deployed'
         ORDER BY deployed_at DESC
         LIMIT 1`
      );
      
      if (rows.length > 0) {
        const row = rows[0];
        this.metadata = row.metadata as MLModelMetadata;
        
        // Load artifact from file system or database
        // For now, we'll reconstruct from metadata if artifact not available
        if (row.artifact_path) {
          await this.loadArtifactFromPath(row.artifact_path);
        }
      }
    } catch (error) {
      console.warn('[ActivityClassifierML] Could not load model from database:', error);
    }
  }

  /**
   * Load artifact from file path
   */
  private async loadArtifactFromPath(path: string): Promise<void> {
    try {
      const fs = await import('fs');
      const data = fs.readFileSync(path);
      const artifact = JSON.parse(data.toString()) as MLModelArtifact;
      this.loadArtifact(artifact);
    } catch (error) {
      console.warn('[ActivityClassifierML] Could not load artifact from path:', error);
    }
  }

  /**
   * Load model from artifact
   */
  private loadArtifact(artifact: MLModelArtifact): void {
    this.vectorizer = {
      vocabulary: new Map(artifact.vocabulary.map((v, i) => [v, i])),
      idf: artifact.idf,
      ngramRange: [1, 2],
      maxFeatures: artifact.vocabulary.length,
    };
    
    this.model = {
      weights: artifact.weights,
      intercept: artifact.intercept,
      classes: artifact.classLabels,
      featureNames: artifact.featureNames,
    };
    
    this.metadata = artifact.metadata;
    this.initialized = true;
  }

  /**
   * Create a default model with basic vocabulary for common carbon activities
   * This is a fallback when no trained model is available
   */
  private async createDefaultModel(): Promise<void> {
    // Default vocabulary based on common carbon activity terms
    const defaultVocab = [
      'electricity', 'power', 'grid', 'kwh', 'mwh', 'consumption', 'usage',
      'diesel', 'hsd', 'high speed diesel', 'litre', 'liter', 'l', 'kl', 'fuel',
      'petrol', 'gasoline', 'motor spirit', 'vehicle', 'transport', 'travel',
      'natural gas', 'png', 'cng', 'piped', 'compressed', 'scm', 'nm3',
      'lpg', 'liquefied petroleum gas', 'cylinder', 'kg', 'tonne', 't',
      'coal', 'steam coal', 'thermal coal', 'biomass', 'wood', 'briquettes', 'pellets',
      'steam', 'heat', 'district heating', 'cooling', 'district cooling',
      'refrigerant', 'r22', 'r410a', 'r32', 'r134a', 'sf6', 'leakage',
      'cement', 'clinker', 'steel', 'aluminium', 'aluminum', 'production',
      'purchased goods', 'procurement', 'capital goods', 'services',
      'business travel', 'air travel', 'flight', 'hotel stay',
      'employee commute', 'commuting', 'staff travel', 'work from home', 'wfh',
      'waste', 'landfill', 'incineration', 'recycling', 'disposal',
      'water', 'wastewater', 'municipal', 'stp', 'etp',
      'freight', 'logistics', 'courier', 'shipment', 'delivery', 'inbound', 'outbound',
      'upstream', 'downstream', 'well to tank', 'wtt', 'energy',
    ];
    
    this.vectorizer = {
      vocabulary: new Map(defaultVocab.map((v, i) => [v, i])),
      idf: new Float32Array(defaultVocab.length).fill(1.0),
      ngramRange: [1, 2],
      maxFeatures: defaultVocab.length,
    };
    
    // Default model with random weights (will be replaced by trained model)
    const classes = [
      'ELECTRICITY',
      'DIESEL_COMBUSTION',
      'PETROL_COMBUSTION',
      'NATURAL_GAS_COMBUSTION',
      'LPG_COMBUSTION',
      'COAL_COMBUSTION',
      'BIOMASS_COMBUSTION',
      'STEAM_PURCHASED',
      'HEAT_PURCHASED',
      'REFRIGERANT_R22',
      'REFRIGERANT_R410A',
      'SF6_LEAKAGE',
      'CEMENT_PRODUCTION',
      'STEEL_PRODUCTION',
      'ALUMINIUM_PRODUCTION',
      'PURCHASED_GOODS_SERVICES',
      'CAPITAL_GOODS',
      'FUEL_ENERGY_UPSTREAM',
      'UPSTREAM_TRANSPORT',
      'WASTE_OPERATIONS',
      'BUSINESS_TRAVEL',
      'EMPLOYEE_COMMUTING',
      'DOWNSTREAM_TRANSPORT',
      'PROCESSING_SOLD_PRODUCTS',
      'USE_OF_SOLD_PRODUCTS',
      'END_OF_LIFE_TREATMENT',
    ];
    
    this.model = {
      weights: new Float32Array(classes.length * defaultVocab.length).fill(0),
      intercept: new Float32Array(classes.length).fill(0),
      classes,
      featureNames: defaultVocab,
    };
    
    // Set some reasonable default weights for common patterns
    this.setDefaultWeights();
    
    this.metadata = {
      modelName: 'carbon_activity_classifier',
      modelVersion: '1.0.0-default',
      modelType: 'activity_classification',
      taskType: 'classification',
      trainingDatasetVersion: 'synthetic-v1',
      featureVersion: 'tfidf-v1',
      trainingTimestamp: new Date().toISOString(),
      evaluationMetrics: {
        accuracy: 0.0,
        macroF1: 0.0,
        perClassF1: {},
      },
      artifactHash: 'default',
      hyperparameters: {
        algorithm: 'tfidf_logistic',
        C: 1.0,
        maxIter: 100,
      },
      trainingExamples: 0,
      validationExamples: 0,
      classes,
    };
  }

  /**
   * Set default weights for keyword-based classification (rule-based fallback)
   */
  private setDefaultWeights(): void {
    if (!this.model || !this.vectorizer) return;
    
    const keywordWeights: Record<string, Record<string, number>> = {
      ELECTRICITY: { electricity: 5, power: 4, grid: 4, kwh: 5, mwh: 4, consumption: 3, usage: 3 },
      DIESEL_COMBUSTION: { diesel: 5, hsd: 5, 'high speed diesel': 5, litre: 3, liter: 3, l: 2, kl: 3, fuel: 2 },
      PETROL_COMBUSTION: { petrol: 5, gasoline: 5, 'motor spirit': 4, vehicle: 2, transport: 2 },
      NATURAL_GAS_COMBUSTION: { 'natural gas': 5, png: 4, cng: 4, piped: 3, compressed: 3, scm: 3, nm3: 3 },
      LPG_COMBUSTION: { lpg: 5, 'liquefied petroleum gas': 4, cylinder: 3, kg: 2 },
      COAL_COMBUSTION: { coal: 5, 'steam coal': 4, 'thermal coal': 4, tonne: 2, t: 2 },
      BIOMASS_COMBUSTION: { biomass: 5, wood: 4, briquettes: 3, pellets: 3, bagasse: 3, 'rice husk': 3 },
      STEAM_PURCHASED: { steam: 5, 'purchased steam': 5, heat: 3, 'district heating': 3 },
      HEAT_PURCHASED: { heat: 4, 'district heating': 4, cooling: 2, 'district cooling': 2 },
      REFRIGERANT_R22: { refrigerant: 3, r22: 5, 'r-22': 5, leakage: 2 },
      REFRIGERANT_R410A: { refrigerant: 3, r410a: 5, 'r-410a': 5, leakage: 2 },
      SF6_LEAKAGE: { sf6: 5, 'sulfur hexafluoride': 5, leakage: 3 },
      CEMENT_PRODUCTION: { cement: 5, clinker: 4, production: 2 },
      STEEL_PRODUCTION: { steel: 5, production: 2 },
      ALUMINIUM_PRODUCTION: { aluminium: 5, aluminum: 5, production: 2 },
      PURCHASED_GOODS_SERVICES: { 'purchased goods': 5, procurement: 4, services: 2 },
      CAPITAL_GOODS: { 'capital goods': 5, equipment: 3, machinery: 3 },
      FUEL_ENERGY_UPSTREAM: { 'well to tank': 5, wtt: 5, 'upstream fuel': 4, 'fuel energy': 3 },
      UPSTREAM_TRANSPORT: { 'inbound logistics': 5, 'upstream transport': 5, 'freight in': 4, inbound: 3 },
      WASTE_OPERATIONS: { waste: 5, landfill: 4, incineration: 4, recycling: 2, disposal: 3 },
      BUSINESS_TRAVEL: { 'business travel': 5, 'air travel': 5, flight: 4, hotel: 3, stay: 2 },
      EMPLOYEE_COMMUTING: { 'employee commute': 5, commuting: 5, 'staff travel': 3, 'work from home': 3, wfh: 3 },
      DOWNSTREAM_TRANSPORT: { 'outbound logistics': 5, 'downstream transport': 5, distribution: 3, 'freight out': 4, delivery: 3 },
      PROCESSING_SOLD_PRODUCTS: { 'processing of sold products': 5, 'sold products': 3, processing: 2 },
      USE_OF_SOLD_PRODUCTS: { 'use of sold products': 5, 'customer use': 4, 'product use': 3 },
      END_OF_LIFE_TREATMENT: { 'end of life': 5, 'product disposal': 4, recycling: 2, disposal: 3 },
    };
    
    for (const [activity, keywords] of Object.entries(keywordWeights)) {
      const classIdx = this.model.classes.indexOf(activity);
      if (classIdx === -1) continue;
      
      for (const [keyword, weight] of Object.entries(keywords)) {
        const featureIdx = this.vectorizer.vocabulary.get(keyword.toLowerCase());
        if (featureIdx !== undefined) {
          this.model.weights[classIdx * this.model.featureNames.length + featureIdx] = weight;
        }
      }
      // Set positive bias for classes with many keywords
      this.model.intercept[classIdx] = 1.0;
    }
  }

  /**
   * Transform input text to TF-IDF feature vector
   */
  private vectorize(input: MLModelInput): Float32Array {
    if (!this.vectorizer) {
      throw new Error('Vectorizer not initialized');
    }
    
    const text = this.buildText(input).toLowerCase();
    const features = new Float32Array(this.vectorizer.maxFeatures);
    
    // Extract n-grams
    const ngrams = this.extractNgrams(text, this.vectorizer.ngramRange);
    
    // Count term frequencies
    const tf = new Map<number, number>();
    for (const ngram of ngrams) {
      const idx = this.vectorizer.vocabulary.get(ngram);
      if (idx !== undefined) {
        tf.set(idx, (tf.get(idx) || 0) + 1);
      }
    }
    
    // Apply TF-IDF
    for (const [idx, count] of tf) {
      const tfValue = count / ngrams.length;
      const idfValue = this.vectorizer.idf[idx];
      features[idx] = tfValue * idfValue;
    }
    
    // L2 normalize
    let norm = 0;
    for (let i = 0; i < features.length; i++) {
      norm += features[i] * features[i];
    }
    norm = Math.sqrt(norm);
    if (norm > 0) {
      for (let i = 0; i < features.length; i++) {
        features[i] /= norm;
      }
    }
    
    return features;
  }

  /**
   * Build text representation from input
   */
  private buildText(input: MLModelInput): string {
    const parts: string[] = [];
    
    if (input.description) parts.push(input.description);
    if (input.supplier) parts.push(input.supplier);
    if (input.documentContext) parts.push(input.documentContext);
    if (input.unit) parts.push(input.unit);
    if (input.documentType) parts.push(input.documentType);
    if (input.geography) parts.push(input.geography);
    if (input.rawText) parts.push(input.rawText);
    if (input.quantity !== undefined) parts.push(String(input.quantity));
    
    return parts.join(' ');
  }

  /**
   * Extract n-grams from text
   */
  private extractNgrams(text: string, range: [number, number]): string[] {
    const tokens = text.split(/\s+/).filter(t => t.length > 0);
    const ngrams: string[] = [];
    
    for (let n = range[0]; n <= range[1]; n++) {
      for (let i = 0; i <= tokens.length - n; i++) {
        ngrams.push(tokens.slice(i, i + n).join(' '));
      }
    }
    
    return ngrams;
  }

  /**
   * Compute softmax probabilities
   */
  private softmax(logits: Float32Array): Float32Array {
    const maxLogit = Math.max(...logits);
    const expLogits = new Float32Array(logits.length);
    let sum = 0;
    
    for (let i = 0; i < logits.length; i++) {
      expLogits[i] = Math.exp(logits[i] - maxLogit);
      sum += expLogits[i];
    }
    
    const probs = new Float32Array(logits.length);
    for (let i = 0; i < logits.length; i++) {
      probs[i] = expLogits[i] / sum;
    }
    
    return probs;
  }

  /**
   * Predict activity class from input
   */
  async predict(input: MLModelInput): Promise<MLInferenceResult> {
    if (!this.initialized) {
      await this.initialize();
    }
    
    if (!this.model || !this.vectorizer) {
      throw new Error('Model not initialized');
    }
    
    const startTime = Date.now();
    
    // Vectorize input
    const features = this.vectorize(input);
    
    // Compute logits: weights * features + intercept
    const logits = new Float32Array(this.model.classes.length);
    
    for (let c = 0; c < this.model.classes.length; c++) {
      let sum = this.model.intercept[c];
      for (let f = 0; f < this.model.featureNames.length; f++) {
        sum += this.model.weights[c * this.model.featureNames.length + f] * features[f];
      }
      logits[c] = sum;
    }
    
    // Get probabilities
    const probs = this.softmax(logits);
    
    // Find top predictions
    const predictions = this.model.classes
      .map((cls, i) => ({ activity: cls, confidence: probs[i] }))
      .sort((a, b) => b.confidence - a.confidence);
    
    const top = predictions[0];
    const alternatives = predictions.slice(1, 4);
    
    // Determine scope and category from activity
    const { scope, category } = this.getScopeAndCategory(top.activity);
    
    const output: MLModelOutput = {
      predictedActivity: top.activity,
      scope,
      category,
      confidence: top.confidence,
      alternatives,
    };
    
    const latencyMs = Date.now() - startTime;
    
    return {
      output,
      metadata: this.metadata!,
      inferenceTimestamp: new Date().toISOString(),
      latencyMs,
      modelVersion: this.metadata!.modelVersion,
    };
  }

  /**
   * Get scope and category for an activity
   */
  private getScopeAndCategory(activity: string): { scope: 1 | 2 | 3; category: string } {
    const scopeMap: Record<string, { scope: 1 | 2 | 3; category: string }> = {
      ELECTRICITY: { scope: 2, category: 'Purchased Electricity' },
      DIESEL_COMBUSTION: { scope: 1, category: 'Stationary Combustion' },
      PETROL_COMBUSTION: { scope: 1, category: 'Stationary Combustion' },
      NATURAL_GAS_COMBUSTION: { scope: 1, category: 'Stationary Combustion' },
      LPG_COMBUSTION: { scope: 1, category: 'Stationary Combustion' },
      COAL_COMBUSTION: { scope: 1, category: 'Stationary Combustion' },
      BIOMASS_COMBUSTION: { scope: 1, category: 'Stationary Combustion' },
      STEAM_PURCHASED: { scope: 2, category: 'Purchased Heat' },
      HEAT_PURCHASED: { scope: 2, category: 'Purchased Heat' },
      REFRIGERANT_R22: { scope: 1, category: 'Fugitive Emissions' },
      REFRIGERANT_R410A: { scope: 1, category: 'Fugitive Emissions' },
      SF6_LEAKAGE: { scope: 1, category: 'Fugitive Emissions' },
      CEMENT_PRODUCTION: { scope: 1, category: 'Industrial Processes' },
      STEEL_PRODUCTION: { scope: 1, category: 'Industrial Processes' },
      ALUMINIUM_PRODUCTION: { scope: 1, category: 'Industrial Processes' },
      PURCHASED_GOODS_SERVICES: { scope: 3, category: 'Category 1' },
      CAPITAL_GOODS: { scope: 3, category: 'Category 2' },
      FUEL_ENERGY_UPSTREAM: { scope: 3, category: 'Category 3' },
      UPSTREAM_TRANSPORT: { scope: 3, category: 'Category 4' },
      WASTE_OPERATIONS: { scope: 3, category: 'Category 5' },
      BUSINESS_TRAVEL: { scope: 3, category: 'Category 6' },
      EMPLOYEE_COMMUTING: { scope: 3, category: 'Category 7' },
      DOWNSTREAM_TRANSPORT: { scope: 3, category: 'Category 9' },
      PROCESSING_SOLD_PRODUCTS: { scope: 3, category: 'Category 10' },
      USE_OF_SOLD_PRODUCTS: { scope: 3, category: 'Category 11' },
      END_OF_LIFE_TREATMENT: { scope: 3, category: 'Category 12' },
    };
    
    return scopeMap[activity] || { scope: 1, category: 'Unknown' };
  }

  /**
   * Get model metadata
   */
  getMetadata(): MLModelMetadata | null {
    return this.metadata;
  }

  /**
   * Check if model is initialized
   */
  isReady(): boolean {
    return this.initialized && this.model !== null && this.vectorizer !== null;
  }
}

export const activityClassifierML = new ActivityClassifierML();