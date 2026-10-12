import { v4 as uuidv4 } from 'uuid';
import { Decimal } from 'decimal.js';
import { 
  CarbonAIExtractionOutput, 
  AIExtractedActivity, 
  ExtractedField,
  AIExtractionContext,
  DocumentType,
  TrustLevel
} from './types';
import { IngestionEngine, IngestionOptions, IngestionContext } from '../ingestionEngine';
import { IngestionSourceType } from '../domain';
import { ActivityNormalizationEngine, RawActivityInput, NormalizationResult, NormalizedActivity } from '../../activityNormalizationService';
import { CalculationEngine, CalculationRequest, CalculationResult, CalculationMethod } from '../../calculationEngine';
import { GHGLedgerService, LedgerPostingInput } from '../../ghgLedgerService';
import { CachedFactorResolutionService } from '../../cachedFactorResolutionService';
import { ResolvedFactor } from '../../factorResolutionService';
import { createHash } from 'crypto';

export interface AIExtractionToPipelineOptions {
  organizationId: string;
  userId: string;
  idempotencyKey?: string;
  reportingPeriodId?: string;
  sourceType: 'AI_DOCUMENT';
  sourceJobId?: string;
  metadata?: Record<string, unknown>;
}

export interface AIPipelineResult {
  success: boolean;
  ingestionId: string;
  activities: Array<{
    activityId: string;
    calculationId?: string;
    ledgerId?: string;
    status: 'CALCULATED' | 'REVIEW_REQUIRED' | 'REJECTED' | 'FAILED';
    errors?: string[];
    warnings?: string[];
    provenance: {
      documentId: string;
      page?: number;
      sheet?: string;
      row?: number;
      lineItemIndex?: number;
      rawTextSnippet?: string;
      extractionConfidence: number;
      boundingBox?: { x: number; y: number; width: number; height: number };
      extractionMethod: string;
    };
  }>;
  errors?: string[];
}

/**
 * AI Ingestion Adapter
 * 
 * Bridges AI document extraction output to the canonical ingestion pipeline.
 * Preserves full provenance from document region through to ledger entry.
 */
export class AIExtractionPipelineAdapter {
  private ingestionEngine: IngestionEngine;
  private normalizationEngine: ActivityNormalizationEngine;
  private calculationEngine: CalculationEngine;

  constructor() {
    this.ingestionEngine = new IngestionEngine();
    this.normalizationEngine = new ActivityNormalizationEngine();
    this.calculationEngine = new CalculationEngine();
  }

  async initialize(): Promise<void> {
    await this.normalizationEngine.initialize();
    await this.calculationEngine.initialize();
  }

  /**
   * Process AI extraction output through the canonical pipeline
   */
  async processExtraction(
    extractionOutput: CarbonAIExtractionOutput,
    options: AIExtractionToPipelineOptions
  ): Promise<AIPipelineResult> {
    const ingestionId = options.idempotencyKey || uuidv4();
    const documentHash = extractionOutput.documentMetadata.documentHash;
    const documentId = extractionOutput.documentMetadata.documentId;
    
    const results: AIPipelineResult['activities'] = [];
    const errors: string[] = [];

    // Create ingestion context for audit trail
    const ingestionContext: IngestionContext = {
      ingestionId,
      organizationId: options.organizationId,
      sourceType: options.sourceType,
      sourceSystem: 'AI_DOCUMENT_INTELLIGENCE',
      payload: extractionOutput,
      reportingPeriodId: options.reportingPeriodId,
      idempotencyKey: options.idempotencyKey,
      metadata: options.metadata,
      requestedBy: options.userId,
      requestedAt: new Date().toISOString(),
      status: 'initialized',
      rawRecords: [],
      parsedCandidates: [],
      normalizedActivities: [],
      calculations: [],
      errors: [],
      warnings: [],
      startedAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      completedAt: undefined,
      jobId: options.sourceJobId
    };

    // Process each extracted activity
    for (const aiActivity of extractionOutput.activities) {
      try {
        const result = await this.processSingleAIActivity(
          aiActivity,
          ingestionContext,
          documentId,
          documentHash,
          extractionOutput.documentClassification,
          options
        );
        results.push(result);
      } catch (e) {
        const error = e instanceof Error ? e.message : String(e);
        errors.push(error);
        results.push({
          activityId: aiActivity.activityId,
          status: 'FAILED',
          errors: [error],
          provenance: {
            documentId,
            page: aiActivity.documentProvenance.page,
            sheet: aiActivity.documentProvenance.sheet,
            row: aiActivity.documentProvenance.row,
            lineItemIndex: aiActivity.documentProvenance.lineItemIndex,
            rawTextSnippet: aiActivity.documentProvenance.rawTextSnippet,
            extractionConfidence: aiActivity.confidence.overall,
            boundingBox: undefined,
            extractionMethod: 'AI'
          }
        });
      }
    }

    const successCount = results.filter(r => r.status === 'CALCULATED').length;
    const reviewCount = results.filter(r => r.status === 'REVIEW_REQUIRED').length;
    const rejectedCount = results.filter(r => r.status === 'REJECTED').length;
    const failedCount = results.filter(r => r.status === 'FAILED').length;

    return {
      success: failedCount === 0 && rejectedCount === 0,
      ingestionId,
      activities: results,
      errors: errors.length > 0 ? errors : undefined
    };
  }

  /**
   * Process a single AI-extracted activity through the full pipeline
   */
  private async processSingleAIActivity(
    aiActivity: AIExtractedActivity,
    ingestionContext: IngestionContext,
    documentId: string,
    documentHash: string,
    documentClassification: any,
    options: AIExtractionToPipelineOptions
  ): Promise<AIPipelineResult['activities'][0]> {
    const activityId = aiActivity.activityId;
    
    // Build provenance from AI extraction
    const provenance = this.buildAIProvenance(aiActivity, documentId);
    
    // Stage 1: Convert AI extraction to canonical RawActivityInput
    const rawInput = this.aiActivityToRawInput(aiActivity, options);
    rawInput.metadata = {
      ...rawInput.metadata,
      aiExtraction: {
        documentId,
        documentHash,
        documentType: documentClassification.documentType,
        documentConfidence: documentClassification.confidence,
        extractionConfidence: aiActivity.confidence.overall,
        confidenceBand: aiActivity.confidence.confidenceBand,
        provenance
      }
    };

    // Stage 2: Normalize through ActivityNormalizationEngine
    const normalizationResult = await this.normalizationEngine.normalize(rawInput);
    
    if (!normalizationResult.success || !normalizationResult.activity) {
      return {
        activityId,
        status: 'REJECTED',
        errors: normalizationResult.errors.map((e: { message: string }) => e.message),
        provenance
      };
    }

    const normalizedActivity = normalizationResult.activity;

    // Stage 3: Resolve factor
    const scopeNum = typeof normalizedActivity.scope === 'string' ? parseInt(normalizedActivity.scope, 10) : normalizedActivity.scope;
    const factorResult = await CachedFactorResolutionService.resolveFactor({
      activityType: normalizedActivity.activityType,
      unit: normalizedActivity.normalizedUnit || '',
      geography: normalizedActivity.geography || 'INDIA',
      scope: scopeNum as 1 | 2 | 3,
      calculationDate: normalizedActivity.activityDate || new Date().toISOString().split('T')[0],
      methodologyVersion: normalizedActivity.methodologyVersion,
    });

    if (!factorResult.factor) {
      return {
        activityId,
        status: 'REVIEW_REQUIRED',
        errors: ['No emission factor could be resolved for this activity'],
        warnings: ['Factor resolution failed - manual review required'],
        provenance
      };
    }

    // Stage 4: Calculate emissions
    const calcRequest: CalculationRequest = {
      calculationId: '',
      idempotencyKey: `${ingestionContext.ingestionId}-${activityId}`,
      organizationId: options.organizationId,
      businessUnitId: normalizedActivity.buId,
      facilityId: normalizedActivity.facilityId,
      assetId: normalizedActivity.assetId,
      emissionSourceId: normalizedActivity.emissionSourceId,
      activityType: normalizedActivity.activityType,
      ghgpScope: scopeNum as 1 | 2 | 3,
      ghgpCategory: normalizedActivity.ghgpCategory || normalizedActivity.activityType,
      activityDate: normalizedActivity.activityDate,
      geography: normalizedActivity.geography || 'INDIA',
      sector: normalizedActivity.sector || 'UNKNOWN',
      methodologyId: rawInput.methodologyId || 'GHG_PROTOCOL_CORPORATE',
      methodologyVersion: rawInput.methodologyVersion || '2015',
      qualityTier: rawInput.qualityTier || 'ESTIMATED',
      calculationMethod: (rawInput.calculationMethod as CalculationMethod) || 'ACTIVITY_FACTOR',
      formulaId: rawInput.formulaId,
      formulaVersion: rawInput.formulaVersion,
      metadata: {
        ...rawInput.metadata,
        aiExtraction: rawInput.metadata.aiExtraction
      },
      requestedBy: options.userId,
      requestedAt: new Date().toISOString(),
      quantity: new Decimal(normalizedActivity.normalizedQuantity.toString()),
      unit: normalizedActivity.normalizedUnit,
      factorCode: factorResult.factor.factorCode,
      factorVersionId: factorResult.factor.factorVersionId,
    };

    const calcResult = await this.calculationEngine.calculate(calcRequest);

    // Stage 5: Post to GHG Ledger
    const ledgerInput: LedgerPostingInput = {
      calculationId: calcResult.calculationId,
      organizationId: options.organizationId,
      facilityId: normalizedActivity.facilityId,
      sourceType: 'AI',
      sourceJobId: options.sourceJobId,
      sourceRowNumber: aiActivity.documentProvenance.row,
      reportingPeriodId: options.reportingPeriodId,
      activityDate: normalizedActivity.activityDate,
      ghgScope: scopeNum as 1 | 2 | 3,
      scope3Category: scopeNum === 3 ? normalizedActivity.activityType : undefined,
      canonicalActivityType: normalizedActivity.activityType,
      emissionCategory: normalizedActivity.ghgpCategory || 'UNKNOWN',
      geography: normalizedActivity.geography || 'INDIA',
      originalQuantity: new Decimal(rawInput.quantity.toString()),
      originalUnit: rawInput.unit,
      normalizedQuantity: new Decimal(normalizedActivity.normalizedQuantity.toString()),
      normalizedUnit: normalizedActivity.normalizedUnit,
      unitConversion: normalizedActivity.unitConversion || undefined,
      factorId: factorResult.factor.factorId,
      factorVersionId: factorResult.factor.factorVersionId,
      factorCode: factorResult.factor.factorCode,
      factorValue: factorResult.factor.factorValue,
      factorUnitNumerator: factorResult.factor.unitNumerator,
      factorUnitDenominator: factorResult.factor.unitDenominator,
      factorGeography: factorResult.factor.geography,
      factorMethodology: factorResult.factor.methodology || 'GHG_PROTOCOL_CORPORATE',
      factorEffectiveFrom: factorResult.factor.effectiveFrom,
      factorSource: factorResult.factor.source,
      factorGwpBasis: factorResult.factor.provenance?.gwpBasis || 'GWP100',
      factorUncertaintyPct: factorResult.factor.provenance?.uncertaintyPct ? new Decimal(factorResult.factor.provenance.uncertaintyPct.toString()) : undefined,
      calculationMethod: (rawInput.calculationMethod as CalculationMethod) || 'ACTIVITY_FACTOR',
      engineVersion: calcResult.engineVersion,
      formulaId: calcResult.formulaId,
      formulaVersion: calcResult.formulaVersion,
      co2e: calcResult.calculatedValue,
      ghgGas: calcResult.ghgGas,
      co2eBasis: calcResult.co2eBasis,
      uncertaintyPct: calcResult.uncertaintyPct,
      gasBreakdown: calcResult.gasBreakdown,
      allocationMethod: calcResult.allocation?.method,
      allocationFactor: calcResult.allocation?.factor,
      allocationBasis: calcResult.allocation?.basis,
      calculationHash: calcResult.calculationHash,
      inputHash: calcResult.inputHash,
      provenanceHash: calcResult.provenance?.factor?.factorId || '',
      calculationDetails: {
        provenance: calcResult.provenance,
        aiExtraction: rawInput.metadata.aiExtraction
      },
      state: 'POSTED',
      postedAt: new Date().toISOString(),
      postedBy: options.userId
    };

    await GHGLedgerService.postCalculation(ledgerInput);

    // Determine final status based on confidence
    let status: AIPipelineResult['activities'][0]['status'] = 'CALCULATED';
    const warnings: string[] = [];
    
    if (aiActivity.confidence.overall < 0.7 || aiActivity.confidence.confidenceBand === 'REVIEW_RECOMMENDED' || aiActivity.confidence.confidenceBand === 'MANUAL_REVIEW_REQUIRED') {
      status = 'REVIEW_REQUIRED';
      warnings.push(`Low extraction confidence: ${(aiActivity.confidence.overall * 100).toFixed(0)}%`);
    }
    
    if (aiActivity.anomalies && aiActivity.anomalies.length > 0) {
      warnings.push(...aiActivity.anomalies.map(a => a.message));
      if (aiActivity.anomalies.some(a => a.severity === 'ERROR' || a.severity === 'CRITICAL')) {
        status = 'REVIEW_REQUIRED';
      }
    }

    return {
      activityId,
      calculationId: calcResult.calculationId,
      status,
      warnings: warnings.length > 0 ? warnings : undefined,
      provenance
    };
  }

  /**
   * Convert AI extracted activity to canonical RawActivityInput
   */
  private aiActivityToRawInput(
    aiActivity: AIExtractedActivity,
    options: AIExtractionToPipelineOptions
  ): RawActivityInput {
    const fields = aiActivity.reconstructedActivity.fields;
    
    // Extract values from ExtractedField objects
    const getFieldValue = <T>(field: ExtractedField<unknown> | undefined, defaultValue: T): T => {
      if (!field) return defaultValue;
      return field.value as unknown as T;
    };

    return {
      date: getFieldValue(fields.activityDate, new Date().toISOString().split('T')[0]),
      activity: getFieldValue(fields.activityType, 'UNKNOWN_ACTIVITY'),
      quantity: getFieldValue(fields.quantity, 0),
      unit: getFieldValue(fields.unit, ''),
      scope: getFieldValue(fields.scope, 1),
      category: getFieldValue(fields.category, ''),
      methodologyId: getFieldValue(fields.methodologyId, 'GHG_PROTOCOL_CORPORATE'),
      methodologyVersion: getFieldValue(fields.methodologyVersion, '2015'),
      qualityTier: getFieldValue(fields.qualityTier, 'ESTIMATED'),
      evidenceIds: [],
      facilityId: getFieldValue(fields.facility, undefined),
      assetId: getFieldValue(fields.asset, undefined),
      emissionSourceId: getFieldValue(fields.emissionSource, undefined),
      buId: getFieldValue(fields.businessUnit, undefined),
      periodId: options.reportingPeriodId,
      factorVersionId: getFieldValue(fields.factorVersionId, undefined),
      factorCode: getFieldValue(fields.factorCode, undefined),
      geography: getFieldValue(fields.geography, 'INDIA'),
      sector: getFieldValue(fields.sector, undefined),
      calculationMethod: getFieldValue(fields.calculationMethod, 'ACTIVITY_FACTOR'),
      formulaId: getFieldValue(fields.formulaId, 'ACTIVITY_FACTOR_V1'),
      formulaVersion: getFieldValue(fields.formulaVersion, '1.0.0'),
      metadata: {
        aiExtraction: {
          activityId: aiActivity.activityId,
          extractionConfidence: aiActivity.confidence.overall,
          confidenceBand: aiActivity.confidence.confidenceBand
        }
      },
      requestedBy: options.userId,
      requestedAt: new Date().toISOString()
    };
  }

  /**
   * Build provenance object from AI extraction metadata
   */
  private buildAIProvenance(aiActivity: AIExtractedActivity, documentId: string): AIPipelineResult['activities'][0]['provenance'] {
    const fields = aiActivity.reconstructedActivity.fields;
    
    // Find the most detailed bounding box from extracted fields
    let boundingBox: { x: number; y: number; width: number; height: number } | undefined;
    for (const field of Object.values(fields)) {
      if (field?.source?.boundingBox) {
        boundingBox = field.source.boundingBox;
        break;
      }
    }

    return {
      documentId,
      page: aiActivity.documentProvenance.page,
      sheet: aiActivity.documentProvenance.sheet,
      row: aiActivity.documentProvenance.row,
      lineItemIndex: aiActivity.documentProvenance.lineItemIndex,
      rawTextSnippet: aiActivity.documentProvenance.rawTextSnippet,
      extractionConfidence: aiActivity.confidence.overall,
      boundingBox,
      extractionMethod: 'AI'
    };
  }
}

export async function getAIExtractionPipelineAdapter(): Promise<AIExtractionPipelineAdapter> {
  const adapter = new AIExtractionPipelineAdapter();
  await adapter.initialize();
  return adapter;
}

export default AIExtractionPipelineAdapter;