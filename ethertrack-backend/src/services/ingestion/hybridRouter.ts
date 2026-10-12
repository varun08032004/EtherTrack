/**
 * ============================================================
 * HYBRID INGESTION ROUTER
 * ============================================================
 * 
 * Routes ingestion records through the appropriate processing path:
 * DETERMINISTIC → ML → LLM → HUMAN_REVIEW
 * 
 * Based on confidence thresholds, data complexity, and cost controls.
 * ============================================================
 */

import { aiModelGateway } from '../ai';
import { mlInferenceEngine, MLModelInput, MLRouterDecision } from '../ml';
import { IngestionEngine, ParsedActivityCandidate, IngestionOptions } from './ingestionEngine';
import { ActivityNormalizationEngine, RawActivityInput } from '../activityNormalizationService';
import { CalculationEngine, CalculationRequest } from '../calculationEngine';
import { safeQuery as query } from '../../db/pool';
import { v4 as uuidv4 } from 'uuid';

export type IngestionRoute = 'deterministic' | 'ml' | 'llm' | 'hybrid' | 'human_review';

export interface RoutingContext {
  organizationId: string;
  userId: string;
  documentType?: string;
  sourceType: string;
  rawData: Record<string, unknown>;
  rowNumber?: number;
  sheetName?: string;
}

export interface RoutingDecision {
  route: IngestionRoute;
  reason: string;
  confidence?: number;
  estimatedCostUsd: number;
  estimatedLatencyMs: number;
  fallbackRoute?: IngestionRoute;
}

export interface HybridIngestionResult {
  success: boolean;
  route: IngestionRoute;
  candidate?: ParsedActivityCandidate;
  calculation?: any;
  inputHash: string;
  calculationHash: string;
  errors: any[];
  warnings: any[];
  routingDecision: RoutingDecision;
  telemetry: {
    deterministicLatencyMs?: number;
    mlLatencyMs?: number;
    llmLatencyMs?: number;
    totalLatencyMs: number;
  };
}

export class HybridIngestionRouter {
  private ingestionEngine: IngestionEngine;
  private normalizationEngine: ActivityNormalizationEngine;
  private calculationEngine: CalculationEngine;
  private initialized = false;

  // Confidence thresholds for routing
  private deterministicThreshold = 0.95;
  private mlThreshold = 0.75;
  private llmThreshold = 0.5;

  // Cost controls
  private maxAiCallsPerDocument = 10;
  private maxTokensPerDocument = 50000;
  private dailyCostLimitUsd = 100; // per organization

  constructor() {
    this.ingestionEngine = new IngestionEngine();
    this.normalizationEngine = new ActivityNormalizationEngine();
    this.calculationEngine = new CalculationEngine();
  }

  async initialize(): Promise<void> {
    if (this.initialized) return;
    
    await this.ingestionEngine.initialize();
    await this.normalizationEngine.initialize();
    await this.calculationEngine.initialize();
    await aiModelGateway.initialize();
    await mlInferenceEngine.initialize();
    
    this.initialized = true;
  }

  /**
   * Process a single ingestion record through the hybrid pipeline
   */
  async processRecord(
    context: RoutingContext,
    options: IngestionOptions = {}
  ): Promise<HybridIngestionResult> {
    if (!this.initialized) {
      await this.initialize();
    }

    const startTime = Date.now();
    const telemetry = {
      deterministicLatencyMs: 0,
      mlLatencyMs: 0,
      llmLatencyMs: 0,
      totalLatencyMs: 0,
    };

    // Step 1: Create raw record
    const rawRecord = this.ingestionEngine.createRawRecord(
      uuidv4(),
      context.sourceType,
      context.rawData,
      {
        rowNumber: context.rowNumber,
        sheetName: context.sheetName,
        sourceReference: context.documentType,
      }
    );

    // Step 2: Check deterministic routing first
    const deterministicDecision = this.checkDeterministicRoute(context, rawRecord);
    if (deterministicDecision.route === 'deterministic') {
      return this.processDeterministic(rawRecord, context, options, startTime, telemetry, deterministicDecision);
    }

    // Step 3: Try ML classification
    const mlDecision = await this.checkMLRoute(context, rawRecord);
    if (mlDecision.route === 'ml') {
      return this.processML(rawRecord, context, options, startTime, telemetry, mlDecision);
    }

    // Step 4: Try LLM extraction
    const llmDecision = await this.checkLLMRoute(context, rawRecord);
    if (llmDecision.route === 'llm') {
      return this.processLLM(rawRecord, context, options, startTime, telemetry, llmDecision);
    }

    // Step 5: Fallback to human review
    return this.processHumanReview(rawRecord, context, options, startTime, telemetry);
  }

  /**
   * Check if deterministic processing is sufficient
   */
  private checkDeterministicRoute(
    context: RoutingContext,
    rawRecord: any
  ): RoutingDecision {
    const data = rawRecord.rawData;
    
    // High confidence structured data patterns
    const hasExplicitActivity = !!data.activityType && typeof data.activityType === 'string';
    const hasQuantity = typeof data.quantity === 'number' && data.quantity > 0;
    const hasUnit = !!data.unit && typeof data.unit === 'string';
    const hasDate = !!data.activityDate && /^\d{4}-\d{2}-\d{2}$/.test(data.activityDate);
    const hasScope = [1, 2, 3].includes(data.scope);
    
    // Known structured formats
    const isStructuredFormat = ['CSV', 'EXCEL', 'ERP', 'API'].includes(context.sourceType);
    
    // Simple unit-quantity pairs
    const isSimpleStructured = hasQuantity && hasUnit && hasDate && 
      ['kWh', 'L', 'kg', 'tonne', 'SCM', 'km', 'MWh'].includes(data.unit);
    
    if (isStructuredFormat && hasExplicitActivity && hasQuantity && hasUnit && hasDate && hasScope) {
      return {
        route: 'deterministic',
        reason: 'Complete structured data with explicit activity type',
        confidence: 1.0,
        estimatedCostUsd: 0,
        estimatedLatencyMs: 5,
      };
    }
    
    if (isSimpleStructured && context.documentType && 
        ['ELECTRICITY_BILL', 'FUEL_INVOICE'].includes(context.documentType)) {
      return {
        route: 'deterministic',
        reason: 'Standard document type with clear quantity/unit',
        confidence: 0.98,
        estimatedCostUsd: 0,
        estimatedLatencyMs: 10,
      };
    }
    
    return { route: 'ml', reason: 'Requires ML classification', estimatedCostUsd: 0, estimatedLatencyMs: 50 };
  }

  /**
   * Check if ML classification can handle this
   */
  private async checkMLRoute(
    context: RoutingContext,
    rawRecord: any
  ): Promise<RoutingDecision> {
    const data = rawRecord.rawData;
    
    // Build ML input
    const mlInput: MLModelInput = {
      description: data.description || data.activity || data.itemDescription || '',
      supplier: data.supplier || data.vendor || data.supplierName,
      documentContext: context.documentType,
      unit: data.unit,
      quantity: data.quantity,
      documentType: context.documentType,
      geography: data.geography || data.country,
    };
    
    // Get ML routing decision
    const mlRoute = mlInferenceEngine.getRoutingDecision(mlInput);
    
    if (mlRoute.route === 'ml') {
      // Run ML inference to get confidence
      try {
        const result = await mlInferenceEngine.infer(mlInput, {
          modelType: 'activity_classification',
          organizationId: context.organizationId,
          userId: context.userId,
        });
        
        if (result.result.output.confidence >= this.mlThreshold) {
          return {
            route: 'ml',
            reason: `ML classification confident (${(result.result.output.confidence * 100).toFixed(1)}%)`,
            confidence: result.result.output.confidence,
            estimatedCostUsd: 0.0001, // ML is very cheap
            estimatedLatencyMs: result.result.latencyMs,
          };
        } else if (result.result.output.confidence >= this.llmThreshold) {
          return {
            route: 'hybrid',
            reason: `ML uncertainty (${(result.result.output.confidence * 100).toFixed(1)}%) - needs LLM refinement`,
            confidence: result.result.output.confidence,
            estimatedCostUsd: 0.002,
            estimatedLatencyMs: result.result.latencyMs + 2000,
            fallbackRoute: 'human_review',
          };
        }
      } catch (error) {
        console.warn('[HybridRouter] ML inference failed:', error);
      }
    }
    
    return { route: 'llm', reason: 'ML confidence too low or failed', estimatedCostUsd: 0.002, estimatedLatencyMs: 2000 };
  }

  /**
   * Check if LLM extraction should be used
   */
  private async checkLLMRoute(
    context: RoutingContext,
    rawRecord: any
  ): Promise<RoutingDecision> {
    const data = rawRecord.rawData;
    
    // Check cost limits
    const costCheck = await this.checkCostLimits(context.organizationId);
    if (!costCheck.allowed) {
      return { route: 'human_review', reason: costCheck.reason, estimatedCostUsd: 0, estimatedLatencyMs: 0 };
    }
    
    // Complex documents that need LLM
    const needsLLM = 
      !data.activityType || // No explicit activity
      data.description?.length > 200 || // Long unstructured text
      ['PDF', 'IMAGE', 'SCANNED_PDF', 'EMAIL', 'NATURAL_LANGUAGE'].includes(context.sourceType) ||
      (data.unit && !['kWh', 'L', 'kg', 'tonne', 'SCM', 'km', 'MWh'].includes(data.unit)); // Non-standard unit
    
    if (needsLLM) {
      return {
        route: 'llm',
        reason: 'Complex/unstructured document requiring LLM extraction',
        estimatedCostUsd: 0.005,
        estimatedLatencyMs: 3000,
        fallbackRoute: 'human_review',
      };
    }
    
    return { route: 'human_review', reason: 'No suitable automated route', estimatedCostUsd: 0, estimatedLatencyMs: 0 };
  }

  /**
   * Check organization cost limits
   */
  private async checkCostLimits(organizationId: string): Promise<{ allowed: boolean; reason?: string }> {
    try {
      const today = new Date().toISOString().split('T')[0];
      const { rows } = await query(
        `SELECT estimated_ai_cost_usd FROM ai_cost_daily 
         WHERE organization_id = $1 AND date = $2`,
        [organizationId, today]
      );
      
      const currentCost = rows[0]?.estimated_ai_cost_usd || 0;
      if (currentCost >= this.dailyCostLimitUsd) {
        return { allowed: false, reason: `Daily AI cost limit exceeded ($${this.dailyCostLimitUsd})` };
      }
      
      return { allowed: true };
    } catch {
      return { allowed: true }; // Allow on error
    }
  }

  /**
   * Process through deterministic pipeline
   */
  private async processDeterministic(
    rawRecord: any,
    context: RoutingContext,
    options: IngestionOptions,
    startTime: number,
    telemetry: any,
    decision: RoutingDecision
  ): Promise<HybridIngestionResult> {
    const detStart = Date.now();
    
    try {
      // Build parsed candidate directly from structured data
      const candidate = this.buildCandidateFromStructured(rawRecord);
      
      // Validate
      const validation = this.ingestionEngine.validateCandidate(candidate);
      if (!validation.valid) {
        return this.createErrorResult('Deterministic validation failed', validation.errors, decision, telemetry, startTime);
      }
      
      // Normalize
      const rawInput: RawActivityInput = {
        date: candidate.fields.activityDate,
        activity: candidate.fields.activityType,
        quantity: candidate.fields.quantity,
        unit: candidate.fields.unit,
        scope: candidate.fields.scope,
        category: candidate.fields.category,
        facilityId: candidate.fields.facilityId,
        assetId: candidate.fields.assetId,
        emissionSourceId: candidate.fields.emissionSourceId,
        buId: candidate.fields.businessUnitId,
        periodId: candidate.fields.periodId,
        methodologyId: candidate.fields.methodologyId,
        methodologyVersion: candidate.fields.methodologyVersion,
        qualityTier: candidate.fields.qualityTier,
        geography: candidate.fields.geography,
        sector: candidate.fields.sector,
        calculationMethod: candidate.fields.calculationMethod,
        formulaId: candidate.fields.formulaId,
        formulaVersion: candidate.fields.formulaVersion,
      };
      
      const normResult = await this.normalizationEngine.normalize(rawInput);
      if (!normResult.success) {
        return this.createErrorResult('Normalization failed', normResult.errors.map(e => e.message), decision, telemetry, startTime);
      }
      
      // Calculate
      const calcRequest: CalculationRequest = {
        organizationId: context.organizationId,
        activityType: normResult.activity!.activityType,
        ghgpScope: normResult.activity!.scope,
        ghgpCategory: normResult.activity!.ghgpCategory,
        quantity: normResult.activity!.normalizedQuantity,
        unit: normResult.activity!.normalizedUnit,
        activityDate: normResult.activity!.activityDate,
        methodologyId: normResult.activity!.methodologyId,
        methodologyVersion: normResult.activity!.methodologyVersion,
        qualityTier: normResult.activity!.qualityTier,
        formulaId: normResult.activity!.formulaId,
        formulaVersion: normResult.activity!.formulaVersion,
        calculationMethod: normResult.activity!.calculationMethod,
        facilityId: normResult.activity!.facilityId,
        geography: normResult.activity!.geography,
        sector: normResult.activity!.sector,
        idempotencyKey: uuidv4(),
      };
      
      const calculation = await this.calculationEngine.calculate(calcRequest);
      
      telemetry.deterministicLatencyMs = Date.now() - detStart;
      telemetry.totalLatencyMs = Date.now() - startTime;
      
      return {
        success: true,
        route: 'deterministic',
        candidate,
        calculation,
        inputHash: normResult.inputHash,
        calculationHash: calculation.calculationHash,
        errors: [],
        warnings: [],
        routingDecision: decision,
        telemetry,
      };
    } catch (error) {
      return this.createErrorResult('Deterministic processing failed', [error instanceof Error ? error.message : 'Unknown error'], decision, telemetry, startTime);
    }
  }

  /**
   * Process through ML pipeline
   */
  private async processML(
    rawRecord: any,
    context: RoutingContext,
    options: IngestionOptions,
    startTime: number,
    telemetry: any,
    decision: RoutingDecision
  ): Promise<HybridIngestionResult> {
    const mlStart = Date.now();
    
    try {
      const data = rawRecord.rawData;
      const mlInput: MLModelInput = {
        description: data.description || data.activity || data.itemDescription || '',
        supplier: data.supplier || data.vendor || data.supplierName,
        documentContext: context.documentType,
        unit: data.unit,
        quantity: data.quantity,
        documentType: context.documentType,
        geography: data.geography || data.country,
      };
      
      const result = await mlInferenceEngine.infer(mlInput, {
        modelType: 'activity_classification',
        organizationId: context.organizationId,
        userId: context.userId,
      });
      
      telemetry.mlLatencyMs = Date.now() - mlStart;
      
      // Build candidate from ML result
      const candidate = this.buildCandidateFromML(rawRecord, result.result.output);
      
      // Validate
      const validation = this.ingestionEngine.validateCandidate(candidate);
      if (!validation.valid) {
        return this.createErrorResult('ML candidate validation failed', validation.errors, decision, telemetry, startTime);
      }
      
      // Normalize
      const rawInput: RawActivityInput = {
        date: candidate.fields.activityDate,
        activity: candidate.fields.activityType,
        quantity: candidate.fields.quantity,
        unit: candidate.fields.unit,
        scope: candidate.fields.scope,
        category: candidate.fields.category,
        facilityId: candidate.fields.facilityId,
        assetId: candidate.fields.assetId,
        emissionSourceId: candidate.fields.emissionSourceId,
        buId: candidate.fields.businessUnitId,
        periodId: candidate.fields.periodId,
        methodologyId: candidate.fields.methodologyId,
        methodologyVersion: candidate.fields.methodologyVersion,
        qualityTier: candidate.fields.qualityTier,
        geography: candidate.fields.geography,
        sector: candidate.fields.sector,
        calculationMethod: candidate.fields.calculationMethod,
        formulaId: candidate.fields.formulaId,
        formulaVersion: candidate.fields.formulaVersion,
      };
      
      const normResult = await this.normalizationEngine.normalize(rawInput);
      if (!normResult.success) {
        return this.createErrorResult('ML normalization failed', normResult.errors.map(e => e.message), decision, telemetry, startTime);
      }
      
      // Calculate
      const calcRequest: CalculationRequest = {
        organizationId: context.organizationId,
        activityType: normResult.activity!.activityType,
        ghgpScope: normResult.activity!.scope,
        ghgpCategory: normResult.activity!.ghgpCategory,
        quantity: normResult.activity!.normalizedQuantity,
        unit: normResult.activity!.normalizedUnit,
        activityDate: normResult.activity!.activityDate,
        methodologyId: normResult.activity!.methodologyId,
        methodologyVersion: normResult.activity!.methodologyVersion,
        qualityTier: normResult.activity!.qualityTier,
        formulaId: normResult.activity!.formulaId,
        formulaVersion: normResult.activity!.formulaVersion,
        calculationMethod: normResult.activity!.calculationMethod,
        facilityId: normResult.activity!.facilityId,
        geography: normResult.activity!.geography,
        sector: normResult.activity!.sector,
        idempotencyKey: uuidv4(),
      };
      
      const calculation = await this.calculationEngine.calculate(calcRequest);
      
      telemetry.totalLatencyMs = Date.now() - startTime;
      
      return {
        success: true,
        route: 'ml',
        candidate,
        calculation,
        inputHash: normResult.inputHash,
        calculationHash: calculation.calculationHash,
        errors: [],
        warnings: [`ML confidence: ${(result.result.output.confidence * 100).toFixed(1)}%`],
        routingDecision: { ...decision, confidence: result.result.output.confidence },
        telemetry,
      };
    } catch (error) {
      return this.createErrorResult('ML processing failed', [error instanceof Error ? error.message : 'Unknown error'], decision, telemetry, startTime);
    }
  }

  /**
   * Process through LLM pipeline
   */
  private async processLLM(
    rawRecord: any,
    context: RoutingContext,
    options: IngestionOptions,
    startTime: number,
    telemetry: any,
    decision: RoutingDecision
  ): Promise<HybridIngestionResult> {
    const llmStart = Date.now();
    
    try {
      // Use AI gateway for LLM extraction
      // This would integrate with the extraction orchestrator
      // For now, return a placeholder that would be implemented
      throw new Error('LLM processing not fully implemented - route to human review');
    } catch (error) {
      return this.createErrorResult('LLM processing failed', [error instanceof Error ? error.message : 'Unknown error'], decision, telemetry, startTime);
    }
  }

  /**
   * Process through human review queue
   */
  private async processHumanReview(
    rawRecord: any,
    context: RoutingContext,
    options: IngestionOptions,
    startTime: number,
    telemetry: any,
    decision: RoutingDecision
  ): Promise<HybridIngestionResult> {
    telemetry.totalLatencyMs = Date.now() - startTime;
    
    // Create review queue item
    // This would integrate with the review queue service
    
    return {
      success: false,
      route: 'human_review',
      candidate: undefined,
      calculation: undefined,
      inputHash: '',
      calculationHash: '',
      errors: [],
      warnings: ['Routed to human review: ' + decision.reason],
      routingDecision: { ...decision, route: 'human_review' },
      telemetry,
    };
  }

  /**
   * Build parsed candidate from structured data
   */
  private buildCandidateFromStructured(rawRecord: any): ParsedActivityCandidate {
    const data = rawRecord.rawData;
    
    return {
      candidateId: uuidv4(),
      ingestionId: rawRecord.ingestionId,
      rawRecordId: rawRecord.recordId,
      fields: {
        activityType: data.activityType,
        quantity: data.quantity,
        unit: data.unit,
        activityDate: data.activityDate,
        scope: data.scope,
        category: data.category,
        facilityId: data.facilityId,
        assetId: data.assetId,
        emissionSourceId: data.emissionSourceId,
        businessUnitId: data.businessUnitId,
        periodId: data.periodId,
        methodologyId: data.methodologyId,
        methodologyVersion: data.methodologyVersion,
        qualityTier: data.qualityTier,
        geography: data.geography,
        sector: data.sector,
        calculationMethod: data.calculationMethod,
        formulaId: data.formulaId,
        formulaVersion: data.formulaVersion,
      },
      confidence: { score: 1.0, level: 'HIGH', source: 'EXACT' },
      fieldConfidence: {},
    };
  }

  /**
   * Build parsed candidate from ML result
   */
  private buildCandidateFromML(rawRecord: any, mlOutput: any): ParsedActivityCandidate {
    const data = rawRecord.rawData;
    
    return {
      candidateId: uuidv4(),
      ingestionId: rawRecord.ingestionId,
      rawRecordId: rawRecord.recordId,
      fields: {
        activityType: mlOutput.predictedActivity,
        quantity: data.quantity,
        unit: data.unit,
        activityDate: data.activityDate,
        scope: mlOutput.scope,
        category: mlOutput.category,
        facilityId: data.facilityId,
        assetId: data.assetId,
        emissionSourceId: data.emissionSourceId,
        businessUnitId: data.businessUnitId,
        periodId: data.periodId,
        methodologyId: data.methodologyId,
        methodologyVersion: data.methodologyVersion,
        qualityTier: data.qualityTier,
        geography: data.geography,
        sector: data.sector,
        calculationMethod: data.calculationMethod,
        formulaId: data.formulaId,
        formulaVersion: data.formulaVersion,
      },
      confidence: { score: mlOutput.confidence, level: this.getConfidenceLevel(mlOutput.confidence), source: 'AI' },
      fieldConfidence: {
        activityType: { score: mlOutput.confidence, level: this.getConfidenceLevel(mlOutput.confidence), source: 'AI' },
      },
    };
  }

  private getConfidenceLevel(score: number): 'HIGH' | 'MEDIUM' | 'LOW' | 'VERY_LOW' {
    if (score >= 0.9) return 'HIGH';
    if (score >= 0.7) return 'MEDIUM';
    if (score >= 0.5) return 'LOW';
    return 'VERY_LOW';
  }

  private createErrorResult(
    message: string,
    errors: string[],
    decision: RoutingDecision,
    telemetry: any,
    startTime: number
  ): HybridIngestionResult {
    telemetry.totalLatencyMs = Date.now() - startTime;
    
    return {
      success: false,
      route: decision.route,
      candidate: undefined,
      calculation: undefined,
      inputHash: '',
      calculationHash: '',
      errors: errors.map(e => ({ code: 'PROCESSING_ERROR', message: e, severity: 'ERROR' })),
      warnings: [],
      routingDecision: decision,
      telemetry,
    };
  }
}

export const hybridIngestionRouter = new HybridIngestionRouter();