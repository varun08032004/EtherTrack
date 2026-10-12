/**
 * Carbon AI Benchmark Runner v2.0
 * 
 * Executes comprehensive accuracy benchmarks against the gold dataset.
 * Measures document classification, activity extraction, field accuracy,
 * confidence calibration, factor retrieval, and cost/latency.
 */

import 'dotenv/config';
import { aiModelGateway } from '../../../ai/modelGateway.mts';
import { ActivityNormalizationEngine } from '../../../activityNormalizationService';
import { FactorResolutionService } from '../../../factorResolutionService';
import { CalculationEngine } from '../../../calculationEngine/CalculationEngine';
import { TwoPassExtractor, createTwoPassExtractor } from '../../../ingestion/ai/twoPassExtractor';
import { classifyDocumentML } from '../../../ingestion/ai/mlDocumentClassifier';
import type { DocumentClassification } from '../../../ingestion/ai/types';
import { ConcurrencyLimiter, RequestTelemetry, RequestTelemetryCollector } from '../../../ai/resilience';
import { AIResponseCache } from '../../../ai/aiResponseCache';
import { randomUUID } from 'crypto';
import { EXAMPLES_BY_SPLIT, GOLD_DATASET_V3 } from '../data/gold/gold-dataset-v3';
import * as fs from 'fs';
import * as path from 'path';

interface BenchmarkCheckpoint {
  benchmarkId: string;
  config: RunConfig;
  completedExamples: string[];
  results: PerExampleResult[];
  startTime: number;
  lastUpdate: number;
}

interface ModelOutput {
  documentClassification: {
    documentType: string;
    confidence: number;
    alternativeTypes: Array<{ documentType: string; confidence: number }>;
    reasoning: string[];
    detectedSignals: string[];
    extractionStrategy: string;
  };
  activities: Array<{
    activityId: string;
    reconstructedActivity: {
      fields: Record<string, {
        value: any;
        confidence: number;
        source: { rawText: string; extractionMethod: string };
        extractionMethod: string;
        normalized: boolean;
      }>;
      completenessScore: number;
      missingRequiredFields: string[];
      derivations: any[];
      readyForCalculation: boolean;
    };
    documentProvenance: {
      documentId: string;
      page: number;
      sheet: string;
      row: number;
      lineItemIndex: number;
      rawTextSnippet: string;
    };
    confidence: Record<string, number>;
    classification: {
      activityType: string;
      scope: number;
      category: string;
      confidence: number;
      alternatives: any[];
    };
    anomalies: any[];
    sourceClaims: Record<string, any>;
  }>;
  confidence: {
    overall: number;
    confidenceBand: string;
    criticalFieldWeights: Record<string, number>;
  };
  warnings: string[];
  unresolvedAmbiguities: string[];
  documentMetadata: {
    documentId: string;
    fileName: string;
    mimeType: string;
    fileSize: number;
    documentHash: string;
  };
}

interface RunConfig {
  split: 'train' | 'validation' | 'test' | 'holdout';
  model: string;
  promptVersion: string;
  useTwoPass: boolean;
  temperature: number;
  maxTokens: number;
  organizationId: string;
  userId: string;
}

export class CarbonAIBenchmarkRunner {
  private config: RunConfig;
  private twoPassExtractor: TwoPassExtractor;
  private normalizationEngine: ActivityNormalizationEngine;
  private factorService: FactorResolutionService;
  private calculationEngine: CalculationEngine;
  private results: PerExampleResult[] = [];
  private startTime: number = 0;
  private telemetryCollector: RequestTelemetryCollector = new RequestTelemetryCollector();
  private concurrencyLimiter: ConcurrencyLimiter;
  private classifierCache: AIResponseCache;

  constructor(config: RunConfig) {
    this.config = config;
    this.twoPassExtractor = createTwoPassExtractor({
      enablePass1Discovery: true,
      enablePass2Extraction: true,
      enableValidation: true,
      enableRetry: true,
      maxRetries: 1,
      retryOnIncomplete: true,
    });
    this.normalizationEngine = new ActivityNormalizationEngine();
    this.factorService = new FactorResolutionService();
    this.calculationEngine = new CalculationEngine();
    this.concurrencyLimiter = new ConcurrencyLimiter({ maxConcurrency: 3, queueTimeoutMs: 300000 });
    this.classifierCache = new AIResponseCache({
      enableClassifierCache: true,
      enableExtractionCache: false,
      maxSize: 500,
      ttlMs: 24 * 60 * 60 * 1000,
    });
  }

  getTelemetryCollector(): RequestTelemetryCollector {
    return this.telemetryCollector;
  }

  async initialize(): Promise<void> {
    await aiModelGateway.initialize();
    await this.normalizationEngine.initialize();
    // FactorResolutionService doesn't have initialize method
    await this.calculationEngine.initialize();
    
    const health = aiModelGateway.getHealthStatus();
    const healthy = health.filter(h => h.status === 'healthy');
    if (healthy.length === 0) {
      throw new Error('No healthy AI providers available');
    }
    console.log(`[Benchmark] Initialized with provider: ${healthy[0].provider}/${healthy[0].model}`);
  }

  async run(checkpointPath?: string): Promise<BenchmarkResult> {
    this.startTime = Date.now();
    const examples = EXAMPLES_BY_SPLIT[this.config.split];
    console.log(`[Benchmark] Running on ${this.config.split} split: ${examples.length} examples`);

    // Load checkpoint if exists
    let completedExampleIds: Set<string> = new Set();
    if (checkpointPath && fs.existsSync(checkpointPath)) {
      try {
        const checkpointData = JSON.parse(fs.readFileSync(checkpointPath, 'utf-8')) as BenchmarkCheckpoint;
        this.results = checkpointData.results || [];
        completedExampleIds = new Set(checkpointData.completedExamples || []);
        console.log(`[Benchmark] Loaded checkpoint: ${completedExampleIds.size} examples already completed`);
      } catch (e) {
        console.warn('[Benchmark] Failed to load checkpoint:', e);
      }
    }

    this.results = this.results || [];
    let totalLatency = 0;
    let totalTokens = 0;
    let totalCost = 0;
    let completed = completedExampleIds.size;

    // Filter out already completed examples
    const remainingExamples = examples.filter(e => !completedExampleIds.has(e.id));
    console.log(`[Benchmark] ${remainingExamples.length} examples remaining`);

    // Process examples with concurrency control
    const processExample = async (example: GoldExample) => {
      const result = await this.concurrencyLimiter.execute(() => this.runExample(example));
      this.results.push(result);
      completedExampleIds.add(example.id);
      completed++;
      
      // Save checkpoint every 5 examples
      if (completed % 5 === 0 && checkpointPath) {
        this.saveCheckpoint(checkpointPath, completedExampleIds);
      }
      
      // Progress
      if (completed % 5 === 0 || completed === examples.length) {
        console.log(`  Progress: ${completed}/${examples.length}`);
      }
      
      return result;
    };

    await Promise.all(remainingExamples.map(example => processExample(example)));

    // Final checkpoint
    if (checkpointPath) {
      this.saveCheckpoint(checkpointPath, completedExampleIds);
    }

    // Sort results by original order
    this.results.sort((a, b) => {
      const idxA = examples.findIndex(e => e.id === a.exampleId);
      const idxB = examples.findIndex(e => e.id === b.exampleId);
      return idxA - idxB;
    });

    for (const result of this.results) {
      totalLatency += result.latencyMs;
      totalTokens += result.tokens;
      totalCost += result.costUsd;
    }

    return this.computeAggregateMetrics(examples.length, totalLatency, totalTokens, totalCost);
  }

  private saveCheckpoint(checkpointPath: string, completedExampleIds: Set<string>): void {
    try {
      const checkpoint: BenchmarkCheckpoint = {
        benchmarkId: `bench-${Date.now()}`,
        config: this.config,
        completedExamples: Array.from(completedExampleIds),
        results: this.results,
        startTime: this.startTime,
        lastUpdate: Date.now(),
      };
      fs.writeFileSync(checkpointPath, JSON.stringify(checkpoint, null, 2));
    } catch (e) {
      console.warn('[Benchmark] Failed to save checkpoint:', e);
    }
  }

  private async runExample(example: GoldExample): Promise<PerExampleResult> {
    const exampleStartTime = Date.now();
    const requestId = randomUUID();
    let attempt = 0;
    let lastError: Error | null = null;
    const maxAttempts = 3;
    
    // Prepare context
    const context = {
      organizationId: this.config.organizationId,
      userId: this.config.userId,
      facilityRegistry: example.document.facility ? [{
        id: `fac-${example.id}`,
        name: example.document.facility,
        location: `${example.document.city}, ${example.document.region}, ${example.document.geography}`
      }] : [],
      assetRegistry: [],
      emissionSourceRegistry: [],
      businessUnits: [],
      reportingPeriod: {
        periodId: `period-${example.id}`,
        startDate: example.document.billingPeriodStart || example.document.documentDate || new Date().toISOString().split('T')[0],
        endDate: example.document.billingPeriodEnd || example.document.documentDate || new Date().toISOString().split('T')[0],
      },
      defaultScope: 2,
      defaultMethodology: 'GHG_PROTOCOL_CORPORATE',
      defaultQualityTier: 'ESTIMATED',
    };

    // Build document text from ground truth
    const documentText = this.buildDocumentText(example);

    // Classify document first (with cache)
    const documentHash = AIResponseCache.computeDocumentHash(documentText);
    const classifierVersion = '1.0.0';
    const taxonomyVersion = '1.0.0';
    
    let classification = this.classifierCache.getClassifierResult(documentHash, classifierVersion, taxonomyVersion);
    
    if (!classification) {
      classification = await classifyDocumentML(documentText, 'application/pdf', {
        hasText: documentText.length > 0,
        fileName: `${example.id}.pdf`
      });
      // Cache the classification result
      if (classification) {
        this.classifierCache.setClassifierResult(documentHash, classifierVersion, taxonomyVersion, classification);
      }
    }

    for (attempt = 0; attempt < 3; attempt++) {
      const attemptStartTime = Date.now();
      const telemetryRecord: RequestTelemetry = {
        requestId: randomUUID(),
        documentId: example.id,
        attempt: attempt + 1,
        startTime: attemptStartTime,
        success: false,
        retryCount: attempt,
      };

      try {
        // Run two-pass extraction
        const twoPassResult = await this.twoPassExtractor.extract(documentText, classification, context as any);

        const latencyMs = Date.now() - exampleStartTime;
        
        // Record successful telemetry
        telemetryRecord.endTime = Date.now();
        telemetryRecord.durationMs = telemetryRecord.endTime - attemptStartTime;
        telemetryRecord.success = true;
        telemetryRecord.latencyMs = latencyMs;
        this.telemetryCollector.record(telemetryRecord);

        // Evaluate against ground truth using two-pass result AND document classification
        return this.evaluateExampleWithTwoPass(example, twoPassResult, classification, latencyMs, 0, 0);
      } catch (error) {
        const err = error as Error;
        lastError = err;
        
        // Record failed telemetry
        telemetryRecord.endTime = Date.now();
        telemetryRecord.durationMs = telemetryRecord.endTime - attemptStartTime;
        telemetryRecord.success = false;
        telemetryRecord.error = {
          message: err.message,
          code: (err as any).code,
          retryable: ((err as any).retryable ?? false) || err.message.includes('timeout') || err.message.includes('network') || err.message.includes('ECONNRESET') || err.message.includes('ETIMEDOUT'),
        };
        this.telemetryCollector.record(telemetryRecord);

        console.error(`[Benchmark] Example ${example.id} attempt ${attempt + 1} failed:`, err.message);
        
        // If this is the last attempt or not a network error, don't retry
        if (attempt === 2 || !this.isRetryableError(err)) {
          console.error(`[Benchmark] Example ${example.id} failed after ${attempt + 1} attempts:`, err.message);
          return this.createFailedResult(example, Date.now() - exampleStartTime, String(err));
        }
        
        // Wait before retry with exponential backoff
        const delay = Math.min(1000 * Math.pow(2, attempt), 30000) + Math.random() * 1000;
        console.warn(`[Benchmark] Retrying example ${example.id} in ${delay}ms (attempt ${attempt + 2}/3)`);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }

    return this.createFailedResult(example, Date.now() - exampleStartTime, String(lastError));
  }

  private isRetryableError(error: Error): boolean {
    const message = error.message.toLowerCase();
    if ((error as any).retryable === true) return true;
    if (message.includes('timeout') || message.includes('network') || 
        message.includes('econnreset') || message.includes('etimedout') ||
        message.includes('econnrefused') || message.includes('enotfound') ||
        message.includes('connect timeout') || message.includes('connect reset')) {
      return true;
    }
    return false;
  }

  private buildDocumentText(example: GoldExample): string {
    // Reconstruct realistic document text from ground truth
    const lines: string[] = [];
    
    lines.push(`${example.document.supplier || 'Unknown Supplier'}`);
    if (example.document.invoiceNumber) {
      lines.push(`Invoice: ${example.document.invoiceNumber}`);
    }
    if (example.document.documentDate) {
      lines.push(`Date: ${this.formatDate(example.document.documentDate)}`);
    }
    if (example.document.facility) {
      lines.push(`Facility: ${example.document.facility}`);
    }
    if (example.document.billingPeriodStart && example.document.billingPeriodEnd) {
      lines.push(`Billing Period: ${this.formatDate(example.document.billingPeriodStart)} - ${this.formatDate(example.document.billingPeriodEnd)}`);
    }
    lines.push('');

    for (const act of example.activities) {
      lines.push(act.rawText);
      lines.push('');
    }

    if (example.document.totalAmount) {
      lines.push(`Total Amount: ${this.formatCurrency(example.document.totalAmount)}`);
    }
    if (example.document.hasGST && example.document.invoiceNumber) {
      lines.push(`GSTIN: ${this.generateMockGSTIN(example.document.supplier)}`);
    }

    return lines.join('\n');
  }

  private formatDate(isoDate: string): string {
    const d = new Date(isoDate);
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  }

  private formatCurrency(amount: number): string {
    if (amount >= 100000) {
      const lakhs = amount / 100000;
      return `Rs ${lakhs.toFixed(2)} lakh`;
    }
    if (amount >= 1000) {
      const thousands = amount / 1000;
      return `Rs ${thousands.toFixed(1)} thousand`;
    }
    return `Rs ${amount}`;
  }

  private generateMockGSTIN(supplier: string | null): string {
    const hash = supplier ? supplier.split('').reduce((a, b) => a + b.charCodeAt(0), 0) : 0;
    return `${String((hash % 30) + 1).padStart(2, '0')}AAACT${String(hash % 10000).padStart(4, '0')}A1Z5`;
  }

  private evaluateExample(
    example: GoldExample, 
    output: any, 
    latencyMs: number, 
    tokens: number, 
    costUsd: number
  ): PerExampleResult {
    const predDocType = output.documentClassification?.documentType || 'UNKNOWN';
    const docTypeCorrect = predDocType === example.document.documentType;

    const predActivities = output.activities || [];
    const goldActivities = example.activities;

    // Match activities by type and evidence
    const activityResults = this.matchActivities(goldActivities, predActivities);

    const errors: string[] = [];
    if (!docTypeCorrect) errors.push(`WRONG_DOC_TYPE: got ${predDocType}`);
    
    for (const ar of activityResults) {
      if (!ar.matched) {
        errors.push(`MISSED_ACTIVITY: ${ar.goldActivity.canonicalActivity}`);
      }
      for (const [field, correct] of Object.entries(ar.fieldAccuracy)) {
        if (!correct) errors.push(`${field.toUpperCase()}_ERROR: ${ar.goldActivity.activityId}`);
      }
    }

    return {
      exampleId: example.id,
      documentType: {
        predicted: predDocType,
        expected: example.document.documentType,
        correct: docTypeCorrect,
      },
      activities: activityResults,
      overallConfidence: output.confidence?.overall || 0,
      latencyMs,
      tokens,
      costUsd,
      routingDecision: 'llm', // Would be extracted from telemetry
    };
  }

  private evaluateExampleWithTwoPass(
    example: GoldExample,
    twoPassResult: any,
    classification: any,
    latencyMs: number,
    tokens: number,
    costUsd: number
  ): PerExampleResult {
    // Use the ACTUAL document classifier output
    const predDocType = classification.documentType || 'UNKNOWN';
    const docTypeCorrect = predDocType === example.document.documentType;

    const predActivities = twoPassResult.finalActivities || [];
    const goldActivities = example.activities || [];

    console.log(`[Benchmark] Evaluating ${example.id}: ${goldActivities.length} gold activities, ${predActivities.length} predicted activities`);

    // Match activities by type and evidence
    const activityResults = this.matchActivitiesTwoPass(goldActivities, predActivities);

    const errors: string[] = [];
    if (!docTypeCorrect) errors.push(`WRONG_DOC_TYPE: got ${predDocType}`);
    
    for (const ar of activityResults) {
      if (!ar.matched && ar.goldActivity) {
        errors.push(`MISSED_ACTIVITY: ${ar.goldActivity.canonicalActivity}`);
      }
      for (const [field, correct] of Object.entries(ar.fieldAccuracy)) {
        if (!correct && ar.goldActivity) errors.push(`${field.toUpperCase()}_ERROR: ${ar.goldActivity.activityId}`);
      }
    }

    return {
      exampleId: example.id,
      documentType: {
        predicted: predDocType,
        expected: example.document.documentType,
        correct: docTypeCorrect,
      },
      activities: activityResults,
      overallConfidence: twoPassResult.finalActivities?.[0]?.confidence?.overall || 0,
      latencyMs,
      tokens,
      costUsd,
      routingDecision: 'llm',
    };
  }

  private matchActivitiesTwoPass(
    goldActivities: GoldExample['activities'],
    predActivities: any[]
  ): PerExampleResult['activities'] {
    const results: PerExampleResult['activities'] = [];
    const matchedPred = new Set<number>();

    if (!goldActivities || goldActivities.length === 0) {
      console.warn('[Benchmark] No gold activities to match');
      // Return false positives for all predictions
      for (let i = 0; i < predActivities.length; i++) {
        const pred = predActivities[i];
        results.push({
          activityId: `false-${pred.activityId || i}`,
          matched: false,
          fieldAccuracy: {
            quantity: false, unit: false, date: false,
            supplier: false, facility: false, scope: false,
            category: false, activity: false,
          },
          confidence: {
            predicted: pred.confidence?.overall || pred.classification?.confidence || 0,
            expected: 0,
          },
          errors: [`FALSE_POSITIVE: ${pred.classification?.activityType || 'unknown'}`],
        });
      }
      return results;
    }

    for (const gold of goldActivities) {
      if (!gold || !gold.canonicalActivity) {
        console.warn('[Benchmark] Gold activity missing canonicalActivity:', gold);
        continue;
      }
      let bestMatch: { idx: number; score: number } | null = null;

      for (let i = 0; i < predActivities.length; i++) {
        if (matchedPred.has(i)) continue;
        const pred = predActivities[i];
        const predType = pred.classification?.activityType;
        const score = this.activitySimilarity(gold.canonicalActivity, predType || '');
        if (!bestMatch || score > bestMatch.score) {
          bestMatch = { idx: i, score };
        }
      }

      if (bestMatch && bestMatch.score > 0.7) {
        matchedPred.add(bestMatch.idx);
        const pred = predActivities[bestMatch.idx];
        const fieldAccuracy = this.evaluateFieldsTwoPass(gold, pred);
        results.push({
          activityId: gold.activityId,
          matched: true,
          fieldAccuracy,
          confidence: {
            predicted: pred.confidence?.overall || pred.classification?.confidence || 0,
            expected: gold.expectedConfidence,
          },
          errors: [],
        });
      } else {
        results.push({
          activityId: gold.activityId,
          matched: false,
          fieldAccuracy: {
            quantity: false, unit: false, date: false,
            supplier: false, facility: false, scope: false,
            category: false, activity: false,
          },
          confidence: {
            predicted: 0,
            expected: gold.expectedConfidence,
          },
          errors: [`MISSED: ${gold.canonicalActivity}`],
        });
      }
    }

    // False positives
    for (let i = 0; i < predActivities.length; i++) {
      if (!matchedPred.has(i)) {
        const pred = predActivities[i];
        results.push({
          activityId: `false-${pred.activityId || i}`,
          matched: false,
          fieldAccuracy: {
            quantity: false, unit: false, date: false,
            supplier: false, facility: false, scope: false,
            category: false, activity: false,
          },
          confidence: {
            predicted: pred.confidence?.overall || pred.classification?.confidence || 0,
            expected: 0,
          },
          errors: [`FALSE_POSITIVE: ${pred.classification?.activityType || 'unknown'}`],
        });
      }
    }

    return results;
  }

  private evaluateFieldsTwoPass(gold: GoldExample['activities'][0], pred: any): Record<string, boolean> {
    if (!gold || !pred) return {
      activity: false, quantity: false, unit: false, date: false,
      supplier: false, facility: false, scope: false, category: false
    };
    const predFields = pred.reconstructedActivity?.fields || {};
    
    return {
      activity: (predFields.activityType?.value || pred.classification?.activityType) === gold.canonicalActivity,
      quantity: this.quantityMatch(predFields.quantity?.value, gold.canonicalQuantity),
      unit: this.unitMatch(predFields.unit?.value, gold.canonicalUnit),
      date: this.dateMatch(predFields.activityDate?.value, gold.activityDate),
      supplier: this.stringMatch(predFields.supplier?.value, gold.supplier),
      facility: this.stringMatch(predFields.city?.value || predFields.region?.value, gold.facility),
      scope: (predFields.scope?.value || pred.classification?.scope) === gold.scope,
      category: this.stringMatch(predFields.category?.value || pred.classification?.category, gold.scopeCategory),
    };
  }

  private matchActivities(
    goldActivities: GoldExample['activities'],
    predActivities: ModelOutput['activities']
  ): PerExampleResult['activities'] {
    const results: PerExampleResult['activities'] = [];
    const matchedPred = new Set<number>();

    for (const gold of goldActivities) {
      let bestMatch: { idx: number; score: number } | null = null;

      for (let i = 0; i < predActivities.length; i++) {
        if (matchedPred.has(i)) continue;
        const pred = predActivities[i];
        const predType = pred.classification?.activityType;
        const score = this.activitySimilarity(gold.canonicalActivity, predType || '');
        if (!bestMatch || score > bestMatch.score) {
          bestMatch = { idx: i, score };
        }
      }

      if (bestMatch && bestMatch.score > 0.7) {
        matchedPred.add(bestMatch.idx);
        const pred = predActivities[bestMatch.idx];
        const fieldAccuracy = this.evaluateFields(gold, pred);
        results.push({
          activityId: gold.activityId,
          matched: true,
          fieldAccuracy,
          confidence: {
            predicted: pred.confidence?.overall || pred.classification?.confidence || 0,
            expected: gold.expectedConfidence,
          },
          errors: [],
        });
      } else {
        results.push({
          activityId: gold.activityId,
          matched: false,
          fieldAccuracy: {
            quantity: false,
            unit: false,
            date: false,
            supplier: false,
            facility: false,
            scope: false,
            category: false,
            activity: false,
          },
          confidence: {
            predicted: 0,
            expected: gold.expectedConfidence,
          },
          errors: [`MISSED: ${gold.canonicalActivity}`],
        });
      }
    }

    // False positives
    for (let i = 0; i < predActivities.length; i++) {
      if (!matchedPred.has(i)) {
        const pred = predActivities[i];
        results.push({
          activityId: `false-${pred.activityId}`,
          matched: false,
          fieldAccuracy: {
            quantity: false,
            unit: false,
            date: false,
            supplier: false,
            facility: false,
            scope: false,
            category: false,
            activity: false,
          },
          confidence: {
            predicted: pred.confidence?.overall || pred.classification?.confidence || 0,
            expected: 0,
          },
          errors: [`FALSE_POSITIVE: ${pred.classification?.activityType}`],
        });
      }
    }

    return results;
  }

  private activitySimilarity(gold: string, pred: string): number {
    if (gold === pred) return 1.0;
    // Check synonyms
    const synonyms: Record<string, string[]> = {
      'GRID_ELECTRICITY': ['ELECTRICITY', 'PURCHASED_ELECTRICITY'],
      'DIESEL_COMBUSTION': ['DIESEL', 'HSD', 'STATIONARY_DIESEL'],
      'PETROL_COMBUSTION': ['PETROL', 'GASOLINE', 'MOTOR_SPIRIT'],
      'NATURAL_GAS_COMBUSTION': ['NATURAL_GAS', 'PNG', 'CNG'],
      'LPG_COMBUSTION': ['LPG'],
      'COAL_COMBUSTION': ['COAL', 'STEAM_COAL'],
      'BUSINESS_TRAVEL': ['AIR_TRAVEL', 'RAIL_TRAVEL', 'TRAVEL'],
      'UPSTREAM_TRANSPORT': ['FREIGHT', 'ROAD_FREIGHT', 'COURIER'],
      'PURCHASED_GOODS_SERVICES': ['PAPER', 'OFFICE_SUPPLIES'],
      'WASTE_OPERATIONS': ['WASTE_DISPOSAL', 'LANDFILL', 'RECYCLING'],
      'STEAM_PURCHASED': ['STEAM', 'PURCHASED_HEAT'],
      'REFRIGERANT_R410A': ['R410A', 'FUGITIVE'],
    };
    const goldSyns = synonyms[gold] || [];
    if (goldSyns.includes(pred)) return 0.9;
    return 0;
  }

  private evaluateFields(gold: GoldExample['activities'][0], pred: ModelOutput['activities'][0]): Record<string, boolean> {
    const predFields = pred.reconstructedActivity?.fields || {};
    
    return {
      activity: (predFields.activityType?.value || pred.classification?.activityType) === gold.canonicalActivity,
      quantity: this.quantityMatch(predFields.quantity?.value, gold.canonicalQuantity),
      unit: this.unitMatch(predFields.unit?.value, gold.canonicalUnit),
      date: this.dateMatch(predFields.activityDate?.value, gold.activityDate),
      supplier: this.stringMatch(predFields.supplier?.value, gold.supplier),
      facility: this.stringMatch(predFields.city?.value || predFields.region?.value, gold.facility),
      scope: (predFields.scope?.value || pred.classification?.scope) === gold.scope,
      category: this.stringMatch(predFields.category?.value || pred.classification?.category, gold.scopeCategory),
    };
  }

  private quantityMatch(pred: any, gold: number): boolean {
    if (pred === null || pred === undefined) return false;
    const predNum = typeof pred === 'string' ? parseFloat(pred.replace(/,/g, '')) : Number(pred);
    if (isNaN(predNum)) return false;
    // Allow 1% tolerance for normalized quantities
    return Math.abs(predNum - gold) / Math.max(1, Math.abs(gold)) < 0.01;
  }

  private unitMatch(pred: any, gold: string): boolean {
    if (!pred) return false;
    const predStr = String(pred).toLowerCase().trim();
    const goldStr = gold.toLowerCase().trim();
    
    // Canonical unit mapping
    const canonical: Record<string, string[]> = {
      'kwh': ['kwh', 'units', 'unit'],
      'mwh': ['mwh'],
      'l': ['l', 'litre', 'litres', 'liter', 'liters'],
      'kl': ['kl', 'kiloliter', 'kilolitre'],
      'scm': ['scm', 'standard cubic meter'],
      'kg': ['kg', 'kilogram'],
      'tonne': ['tonne', 'mt', 'metric ton'],
      'km': ['km', 'kilometer', 'kilometre'],
      'tkm': ['tkm', 'tonne-km', 'tonne-kilometer'],
      'pkm': ['pkm', 'passenger-km', 'passenger-kilometer'],
      'shipment': ['shipment', 'shipments'],
    };
    
    for (const [canon, variants] of Object.entries(canonical)) {
      if (variants.includes(goldStr) && variants.includes(predStr)) return true;
    }
    return predStr === goldStr;
  }

  private dateMatch(pred: any, gold: string | null): boolean {
    if (!gold) return !pred;
    if (!pred) return false;
    const predDate = String(pred).split('T')[0];
    return predDate === gold;
  }

  private stringMatch(pred: any, gold: string | null): boolean {
    if (!gold) return !pred;
    if (!pred) return false;
    return String(pred).toLowerCase().includes(String(gold).toLowerCase()) ||
           String(gold).toLowerCase().includes(String(pred).toLowerCase());
  }

  private createFailedResult(example: GoldExample, latencyMs: number, error: string): PerExampleResult {
    return {
      exampleId: example.id,
      documentType: { predicted: 'ERROR', expected: example.document.documentType, correct: false },
      activities: example.activities.map(a => ({
        activityId: a.activityId,
        matched: false,
        fieldAccuracy: {
          quantity: false, unit: false, date: false,
          supplier: false, facility: false, scope: false,
          category: false, activity: false,
        },
        confidence: { predicted: 0, expected: a.expectedConfidence },
        errors: [`EXTRACTION_FAILED: ${error}`],
      })),
      overallConfidence: 0,
      latencyMs,
      tokens: 0,
      costUsd: 0,
      routingDecision: 'error',
    };
  }

  private computeAggregateMetrics(
    totalExamples: number,
    totalLatency: number,
    totalTokens: number,
    totalCost: number
  ): BenchmarkResult {
    // Document classification
    const docTypeResults = this.results.map(r => r.documentType);
    const docTypeCorrect = docTypeResults.filter(r => r.correct).length;
    const docTypes = [...new Set(docTypeResults.map(r => r.expected))];
    
    const docClassMetrics: ClassificationMetrics = {
      accuracy: docTypeCorrect / totalExamples,
      macroF1: 0, // Simplified
      weightedF1: 0,
      perClass: {},
      confusionMatrix: [],
      classLabels: docTypes,
    };

    // Activity extraction
    const allActivities = this.results.flatMap(r => r.activities);
    const totalGold = allActivities.filter(a => a.activityId.startsWith('gold-')).length;
    const totalPred = allActivities.length;
    const matched = allActivities.filter(a => a.matched).length;
    const missed = allActivities.filter(a => !a.matched && a.activityId.startsWith('gold-')).length;
    const falsePos = allActivities.filter(a => !a.matched && !a.activityId.startsWith('gold-')).length;

    const activityMetrics: ExtractionMetrics = {
      activityPrecision: totalPred > 0 ? (totalPred - falsePos) / totalPred : 0,
      activityRecall: totalGold > 0 ? matched / totalGold : 0,
      activityF1: 0,
      activitiesPresent: totalGold,
      activitiesExtracted: totalPred,
      missedActivities: missed,
      falseActivities: falsePos,
      byDifficulty: {},
    };
    activityMetrics.activityF1 = 
      (activityMetrics.activityPrecision + activityMetrics.activityRecall) > 0
        ? 2 * activityMetrics.activityPrecision * activityMetrics.activityRecall / 
          (activityMetrics.activityPrecision + activityMetrics.activityRecall)
        : 0;

    // Field accuracy
    const fieldAcc = this.computeFieldAccuracy();
    
    // Multi-activity
    const multiActivity = this.computeMultiActivityMetrics();
    
    // Calibration
    const calibration = this.computeCalibrationMetrics();
    
    // Factor retrieval (simplified - would need factor service integration)
    const factorRetrieval: FactorRetrievalMetrics = {
      top1Accuracy: 0,
      top3Recall: 0,
      top5Recall: 0,
      unresolvedRate: 0,
      wrongFactorRate: 0,
      byActivity: {},
    };

    // Cost/Latency
    const latencies = this.results.map(r => r.latencyMs).sort((a, b) => a - b);
    const costLatency: CostLatencyMetrics = {
      avgLatencyMs: totalLatency / totalExamples,
      p50LatencyMs: latencies[Math.floor(latencies.length * 0.5)] || 0,
      p95LatencyMs: latencies[Math.floor(latencies.length * 0.95)] || 0,
      p99LatencyMs: latencies[Math.floor(latencies.length * 0.99)] || 0,
      avgCostUsd: totalCost / totalExamples,
      avgInputTokens: 0,
      avgOutputTokens: 0,
      costPerActivity: totalCost / allActivities.filter(a => a.matched).length || 0,
      costPerAcceptedActivity: totalCost / allActivities.filter(a => a.matched && a.confidence.predicted > 0.8).length || 0,
    };

    // Error taxonomy
    const errorTaxonomy = this.computeErrorTaxonomy();

    return {
      datasetVersion: GOLD_DATASET_V3.version,
      model: this.config.model,
      promptVersion: this.config.promptVersion,
      timestamp: new Date().toISOString(),
      split: this.config.split,
      documentClassification: docClassMetrics,
      activityExtraction: activityMetrics,
      fieldAccuracy: fieldAcc,
      multiActivity,
      calibration,
      factorRetrieval,
      costLatency,
      errorTaxonomy,
      perExample: this.results,
    };
  }

  private computeFieldAccuracy(): FieldAccuracyMetrics {
    const matchedActivities = this.results.flatMap(r => r.activities.filter(a => a.matched));
    
    const fields = ['activity', 'quantity', 'unit', 'date', 'supplier', 'facility', 'scope', 'category'] as const;
    const fieldAccuracy: Record<string, { correct: number; total: number }> = {};
    
    for (const field of fields) {
      fieldAccuracy[field] = { correct: 0, total: 0 };
    }

    for (const act of matchedActivities) {
      for (const field of fields) {
        fieldAccuracy[field].total++;
        if (act.fieldAccuracy[field]) fieldAccuracy[field].correct++;
      }
    }

    const makeCategorical = (field: string): CategoricalAccuracy => {
      const fa = fieldAccuracy[field];
      return {
        accuracy: fa.total > 0 ? fa.correct / fa.total : 0,
        macroF1: fa.total > 0 ? fa.correct / fa.total : 0,
        confusionMatrix: {},
      };
    };

    const quantityAcc: NumericAccuracy = {
      exactMatch: fieldAccuracy.quantity.total > 0 ? fieldAccuracy.quantity.correct / fieldAccuracy.quantity.total : 0,
      mae: 0, // Would need actual values
      mape: 0,
      within1Percent: fieldAccuracy.quantity.total > 0 ? fieldAccuracy.quantity.correct / fieldAccuracy.quantity.total : 0,
      within5Percent: fieldAccuracy.quantity.total > 0 ? fieldAccuracy.quantity.correct / fieldAccuracy.quantity.total : 0,
      byMagnitude: {},
    };

    return {
      quantity: quantityAcc,
      unit: {
        exactMatch: fieldAccuracy.unit.total > 0 ? fieldAccuracy.unit.correct / fieldAccuracy.unit.total : 0,
        dimensionallyValid: 0,
        canonicalMatch: 0,
        confusionMatrix: {},
      },
      date: {
        exactMatch: fieldAccuracy.date.total > 0 ? fieldAccuracy.date.correct / fieldAccuracy.date.total : 0,
        within1Day: 0,
        within7Days: 0,
        parseable: 0,
      },
      supplier: makeCategorical('supplier'),
      facility: makeCategorical('facility'),
      scope: makeCategorical('scope'),
      category: makeCategorical('category'),
      activity: makeCategorical('activity'),
    };
  }

  private computeMultiActivityMetrics(): MultiActivityMetrics {
    const multiDocResults = this.results.filter(r => {
      const example = EXAMPLES_BY_SPLIT[this.config.split].find(e => e.id === r.exampleId);
      return example?.document.isMultiActivity;
    });

    const multiActivities = multiDocResults.flatMap(r => r.activities.filter(a => a.activityId.startsWith('gold-')));
    const totalGoldMulti = multiActivities.length;
    const allFound = multiDocResults.filter(r => 
      r.activities.filter(a => a.activityId.startsWith('gold-') && a.matched).length ===
      EXAMPLES_BY_SPLIT[this.config.split].find(e => e.id === r.exampleId)?.activities.length
    ).length;

    return {
      recall: totalGoldMulti > 0 ? multiActivities.filter(a => a.matched).length / totalGoldMulti : 0,
      precision: 1, // Simplified
      f1: 0,
      documentsWithMultiple: multiDocResults.length,
      allActivitiesFound: allFound,
      partialMatches: multiDocResults.length - allFound,
      completeMisses: 0,
    };
  }

  private computeCalibrationMetrics(): CalibrationMetrics {
    const matched = this.results.flatMap(r => r.activities.filter(a => a.matched));
    if (matched.length === 0) {
      return { ece: 0, brierScore: 0, reliability: [], autoAcceptPrecision: 0, reviewRate: 0, falseAcceptRate: 0, falseRejectRate: 0 };
    }

    // Bin by predicted confidence
    const bins = [0, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95, 1.0];
    const reliability: CalibrationMetrics['reliability'] = [];
    let ece = 0;
    let brier = 0;

    for (let i = 0; i < bins.length - 1; i++) {
      const binActivities = matched.filter(a => 
        a.confidence.predicted >= bins[i] && a.confidence.predicted < bins[i + 1]
      );
      if (binActivities.length === 0) continue;
      
      const avgPred = binActivities.reduce((sum, a) => sum + a.confidence.predicted, 0) / binActivities.length;
      const avgActual = binActivities.filter(a => 
        Object.values(a.fieldAccuracy).every(v => v)
      ).length / binActivities.length;
      
      reliability.push({
        bin: `${bins[i]}-${bins[i+1]}`,
        predicted: avgPred,
        actual: avgActual,
        count: binActivities.length,
      });
      
      ece += Math.abs(avgPred - avgActual) * binActivities.length;
      brier += binActivities.reduce((sum, a) => sum + Math.pow(a.confidence.predicted - (Object.values(a.fieldAccuracy).every(v => v) ? 1 : 0), 2), 0);
    }

    ece /= matched.length;
    brier /= matched.length;

    const autoAccept = matched.filter(a => a.confidence.predicted >= 0.9);
    const autoAcceptCorrect = autoAccept.filter(a => Object.values(a.fieldAccuracy).every(v => v)).length;
    
    return {
      ece,
      brierScore: brier,
      reliability,
      autoAcceptPrecision: autoAccept.length > 0 ? autoAcceptCorrect / autoAccept.length : 0,
      reviewRate: matched.filter(a => a.confidence.predicted < 0.9 && a.confidence.predicted >= 0.5).length / matched.length,
      falseAcceptRate: 0,
      falseRejectRate: 0,
    };
  }

  private computeErrorTaxonomy(): ErrorTaxonomy {
    const taxonomy: ErrorTaxonomy = {
      WRONG_ACTIVITY: 0,
      MISSED_ACTIVITY: 0,
      WRONG_QUANTITY: 0,
      WRONG_UNIT: 0,
      WRONG_DATE: 0,
      WRONG_SCOPE: 0,
      WRONG_CATEGORY: 0,
      WRONG_SUPPLIER: 0,
      WRONG_FACILITY: 0,
      HALLUCINATION: 0,
      OCR_ERROR: 0,
      AMBIGUITY: 0,
      DOCUMENT_LAYOUT_FAILURE: 0,
      MULTI_ACTIVITY_FAILURE: 0,
      DUPLICATE_FAILURE: 0,
      ANOMALY_FAILURE: 0,
      FACTOR_RETRIEVAL_FAILURE: 0,
      OTHER: 0,
    };

    for (const result of this.results) {
      for (const act of result.activities) {
        for (const error of act.errors) {
          if (error.startsWith('WRONG_ACTIVITY') || error.startsWith('FALSE_POSITIVE')) taxonomy.WRONG_ACTIVITY++;
          else if (error.startsWith('MISSED')) taxonomy.MISSED_ACTIVITY++;
          else if (error.includes('QUANTITY')) taxonomy.WRONG_QUANTITY++;
          else if (error.includes('UNIT')) taxonomy.WRONG_UNIT++;
          else if (error.includes('DATE')) taxonomy.WRONG_DATE++;
          else if (error.includes('SCOPE')) taxonomy.WRONG_SCOPE++;
          else if (error.includes('CATEGORY')) taxonomy.WRONG_CATEGORY++;
          else if (error.includes('SUPPLIER')) taxonomy.WRONG_SUPPLIER++;
          else if (error.includes('FACILITY')) taxonomy.WRONG_FACILITY++;
          else if (error.includes('HALLUCINATION')) taxonomy.HALLUCINATION++;
          else if (error.includes('OCR')) taxonomy.OCR_ERROR++;
          else if (error.includes('AMBIGUITY')) taxonomy.AMBIGUITY++;
          else if (error.includes('LAYOUT')) taxonomy.DOCUMENT_LAYOUT_FAILURE++;
          else if (error.includes('MULTI')) taxonomy.MULTI_ACTIVITY_FAILURE++;
          else if (error.includes('DUPLICATE')) taxonomy.DUPLICATE_FAILURE++;
          else if (error.includes('ANOMALY')) taxonomy.ANOMALY_FAILURE++;
          else if (error.includes('FACTOR')) taxonomy.FACTOR_RETRIEVAL_FAILURE++;
          else taxonomy.OTHER++;
        }
      }
      if (!result.documentType.correct) taxonomy.WRONG_ACTIVITY++;
    }

    return taxonomy;
  }
}

export async function runBenchmark(config: RunConfig): Promise<BenchmarkResult> {
  const runner = new CarbonAIBenchmarkRunner(config);
  await runner.initialize();
  return runner.run();
}

export function generateReport(result: BenchmarkResult): string {
  let report = '';
  report += '# Carbon AI Benchmark Report\n\n';
  report += `**Dataset:** ${result.datasetVersion}  \n`;
  report += `**Model:** ${result.model}  \n`;
  report += `**Prompt:** ${result.promptVersion}  \n`;
  report += `**Split:** ${result.split}  \n`;
  report += `**Date:** ${result.timestamp}  \n\n`;

  report += '## Document Classification\n';
  report += `| Metric | Value |\n|--------|-------|\n`;
  report += `| Accuracy | ${(result.documentClassification.accuracy * 100).toFixed(1)}% |\n`;
  report += `| Macro F1 | ${(result.documentClassification.macroF1 * 100).toFixed(1)}% |\n`;
  report += `| Weighted F1 | ${(result.documentClassification.weightedF1 * 100).toFixed(1)}% |\n\n`;

  report += '## Activity Extraction\n';
  report += `| Metric | Value |\n|--------|-------|\n`;
  report += `| Precision | ${(result.activityExtraction.activityPrecision * 100).toFixed(1)}% |\n`;
  report += `| Recall | ${(result.activityExtraction.activityRecall * 100).toFixed(1)}% |\n`;
  report += `| F1 | ${(result.activityExtraction.activityF1 * 100).toFixed(1)}% |\n`;
  report += `| Activities Present | ${result.activityExtraction.activitiesPresent} |\n`;
  report += `| Activities Extracted | ${result.activityExtraction.activitiesExtracted} |\n`;
  report += `| Missed | ${result.activityExtraction.missedActivities} |\n`;
  report += `| False Positives | ${result.activityExtraction.falseActivities} |\n\n`;

  report += '## Field Accuracy\n';
  report += `| Field | Accuracy |\n|-------|----------|\n`;
  report += `| Activity | ${(result.fieldAccuracy.activity.accuracy * 100).toFixed(1)}% |\n`;
  report += `| Quantity | ${(result.fieldAccuracy.quantity.exactMatch * 100).toFixed(1)}% |\n`;
  report += `| Unit | ${(result.fieldAccuracy.unit.exactMatch * 100).toFixed(1)}% |\n`;
  report += `| Date | ${(result.fieldAccuracy.date.exactMatch * 100).toFixed(1)}% |\n`;
  report += `| Supplier | ${(result.fieldAccuracy.supplier.accuracy * 100).toFixed(1)}% |\n`;
  report += `| Facility | ${(result.fieldAccuracy.facility.accuracy * 100).toFixed(1)}% |\n`;
  report += `| Scope | ${(result.fieldAccuracy.scope.accuracy * 100).toFixed(1)}% |\n`;
  report += `| Category | ${(result.fieldAccuracy.category.accuracy * 100).toFixed(1)}% |\n\n`;

  report += '## Multi-Activity\n';
  report += `| Metric | Value |\n|--------|-------|\n`;
  report += `| Recall | ${(result.multiActivity.recall * 100).toFixed(1)}% |\n`;
  report += `| Documents with Multiple | ${result.multiActivity.documentsWithMultiple} |\n`;
  report += `| All Activities Found | ${result.multiActivity.allActivitiesFound} |\n`;
  report += `| Partial Matches | ${result.multiActivity.partialMatches} |\n\n`;

  report += '## Confidence Calibration\n';
  report += `| Metric | Value |\n|--------|-------|\n`;
  report += `| ECE | ${result.calibration.ece.toFixed(4)} |\n`;
  report += `| Brier Score | ${result.calibration.brierScore.toFixed(4)} |\n`;
  report += `| Auto-Accept Precision | ${(result.calibration.autoAcceptPrecision * 100).toFixed(1)}% |\n`;
  report += `| Review Rate | ${(result.calibration.reviewRate * 100).toFixed(1)}% |\n\n`;

  report += '## Factor Retrieval\n';
  report += `| Metric | Value |\n|--------|-------|\n`;
  report += `| Top-1 Accuracy | ${(result.factorRetrieval.top1Accuracy * 100).toFixed(1)}% |\n`;
  report += `| Top-3 Recall | ${(result.factorRetrieval.top3Recall * 100).toFixed(1)}% |\n`;
  report += `| Top-5 Recall | ${(result.factorRetrieval.top5Recall * 100).toFixed(1)}% |\n`;
  report += `| Unresolved Rate | ${(result.factorRetrieval.unresolvedRate * 100).toFixed(1)}% |\n`;
  report += `| Wrong Factor Rate | ${(result.factorRetrieval.wrongFactorRate * 100).toFixed(1)}% |\n\n`;

  report += '## Cost & Latency\n';
  report += `| Metric | Value |\n|--------|-------|\n`;
  report += `| Avg Latency | ${result.costLatency.avgLatencyMs.toFixed(0)}ms |\n`;
  report += `| P95 Latency | ${result.costLatency.p95LatencyMs.toFixed(0)}ms |\n`;
  report += `| Avg Cost | $${result.costLatency.avgCostUsd.toFixed(6)} |\n`;
  report += `| Cost/Activity | $${result.costLatency.costPerActivity.toFixed(6)} |\n\n`;

  report += '## Error Taxonomy (Top 10)\n';
  const sortedErrors = Object.entries(result.errorTaxonomy)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10);
  report += `| Error Type | Count |\n|------------|-------|\n`;
  for (const [type, count] of sortedErrors) {
    if (count > 0) report += `| ${type} | ${count} |\n`;
  }
  report += '\n';

  return report;
}