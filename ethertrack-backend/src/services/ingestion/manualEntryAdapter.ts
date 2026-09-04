import { IngestionRequest, IngestionSourceType, RawActivityInput, NormalizationResult, NormalizedActivity } from './domain';
import { ActivityNormalizationEngine, RawActivityInput as NormRawActivityInput } from '../activityNormalizationService';
import { CalculationEngine, CalculationRequest, CalculationResult } from '../calculationEngine';
import { IngestionEngine, IngestionRequest, IngestionOptions } from './ingestionEngine';
import { Decimal } from 'decimal.js';

/**
 * Manual Entry Adapter
 * 
 * Converts legacy manual entry payload into canonical IngestionRequest
 * and processes it through the canonical ingestion pipeline.
 * 
 * This adapter does NOT calculate emissions.
 * It only validates, maps, sanitizes, and preserves raw input.
 */
export class ManualEntryAdapter {
  private ingestionEngine: IngestionEngine;
  private normalizationEngine: ActivityNormalizationEngine;

  constructor() {
    this.normalizationEngine = new ActivityNormalizationEngine();
    this.ingestionEngine = new IngestionEngine();
  }

  async initialize(): Promise<void> {
    await this.normalizationEngine.initialize();
  }

  /**
   * Convert legacy manual entry payload to canonical IngestionRequest
   */
  createIngestionRequest(legacyPayload: any, context: {
    userId: string;
    organizationId: string;
    businessUnitId?: string;
    facilityId?: string;
    assetId?: string;
    emissionSourceId?: string;
    requestedBy: string;
    idempotencyKey?: string;
    reportingPeriodId?: string;
    metadata?: Record<string, unknown>;
  }): IngestionRequest {
    const payload = this.mapLegacyPayload(legacyPayload);
    
    return {
      ingestionId: crypto.randomUUID(),
      organizationId: context.organizationId,
      sourceType: 'MANUAL' as IngestionSourceType,
      sourceSystem: 'manual-entry',
      payload: {
        ...payload,
        rawPayload: legacyPayload, // Preserve original payload
        context
      },
      reportingPeriodId: context.reportingPeriodId,
      idempotencyKey: context.idempotencyKey,
      metadata: {
        ...context.metadata,
        sourceSystem: 'manual-entry',
        legacyRoute: '/api/emissions/log'
      },
      requestedBy: context.requestedBy,
      requestedAt: new Date().toISOString()
    };
  }

  /**
   * Map legacy payload to canonical ingestion payload
   */
  private mapLegacyPayload(legacy: any): IngestionRequest['payload'] {
    // Map various field aliases to canonical field names
    const getValue = (obj: any, keys: string[]): any => {
      for (const key of keys) {
        if (obj[key] !== undefined && obj[key] !== null && obj[key] !== '') {
          return obj[key];
        }
      }
      return undefined;
    };

    const activity = getValue(legacy, ['activity', 'activityType', 'activity_type', 'type', 'category']);
    const quantity = getValue(legacy, ['quantity', 'amount', 'value', 'consumption', 'usage']);
    const unit = getValue(legacy, ['unit', 'units', 'measurementUnit', 'measurement_unit']);
    const activityDate = getValue(legacy, ['activityDate', 'date', 'emissionDate', 'emission_date']);
    const scope = getValue(legacy, ['scope', 'ghgpScope', 'ghgp_scope']);
    const category = getValue(legacy, ['category', 'ghgpCategory', 'ghgp_category', 'activitySubtype']);
    const methodologyId = getValue(legacy, ['methodologyId', 'methodology_id', 'methodology']);
    const methodologyVersion = getValue(legacy, ['methodologyVersion', 'methodology_version', 'methodologyVersion']);
    const qualityTier = getValue(legacy, ['qualityTier', 'quality_tier', 'quality']);
    const factorCode = getValue(legacy, ['factorCode', 'factor_code', 'factorCode']);
    const factorVersionId = getValue(legacy, ['factorVersionId', 'factor_version_id', 'factorVersionId']);
    const geography = getValue(legacy, ['geography', 'country', 'geography']);
    const region = getValue(legacy, ['region', 'state', 'province']);
    const sector = getValue(legacy, ['sector', 'sector']);
    const calculationMethod = getValue(legacy, ['calculationMethod', 'calculation_method', 'method']);
    const formulaId = getValue(legacy, ['formulaId', 'formula_id', 'formulaId']);
    const formulaVersion = getValue(legacy, ['formulaVersion', 'formula_version', 'formulaVersion']);
    const metadata = getValue(legacy, ['metadata', 'meta', 'extra', 'extraData']);
    const evidenceId = getValue(legacy, ['evidenceId', 'evidence_id', 'evidenceId', 'evidenceIds']);
    const facilityId = getValue(legacy, ['facilityId', 'facility_id', 'facilityId']);
    const assetId = getValue(legacy, ['assetId', 'asset_id', 'assetId']);
    const emissionSourceId = getValue(legacy, ['emissionSourceId', 'emission_source_id', 'emissionSourceId']);
    const businessUnitId = getValue(legacy, ['businessUnitId', 'business_unit_id', 'businessUnitId']);
    const periodId = getValue(legacy, ['periodId', 'period_id', 'reportingPeriodId', 'reporting_period_id']);

    // Parse quantity safely
    const parseQuantity = (val: any): number | null => {
      if (val === undefined || val === null || val === '') return null;
      const parsed = parseFloat(String(val).replace(/,/g, ''));
      return isFinite(parsed) ? parsed : null;
    };

    const parsedQuantity = parseQuantity(getValue(legacy, ['quantity', 'amount', 'value', 'consumption', 'usage']));

    return {
      activityType: activity,
      quantity: parsedQuantity,
      unit,
      activityDate,
      scope: scope ? parseInt(String(scope)) : undefined,
      ghgpCategory: category,
      methodologyId: methodologyId || 'GHG_PROTOCOL_CORPORATE',
      methodologyVersion: methodologyVersion || '2015',
      qualityTier: qualityTier || 'ESTIMATED',
      factorCode,
      factorVersionId,
      geography,
      region,
      sector,
      calculationMethod: calculationMethod || 'ACTIVITY_FACTOR',
      formulaId: formulaId || 'ACTIVITY_FACTOR_V1',
      formulaVersion: formulaVersion || '1.0.0',
      metadata,
      evidenceId,
      facilityId,
      assetId,
      emissionSourceId,
      businessUnitId,
      periodId,
      factorVersionId,
      // Preserve original client-provided values for audit comparison
      clientProvided: {
        co2e: parseFloat(String(getValue(legacy, ['co2e', 'co2e', 'CO2e']))) || null,
        factor: parseFloat(String(getValue(legacy, ['factor', 'factorValue', 'factor_value']))) || null,
        factorCode: factorCode,
        factorVersionId
      }
    };
  }

  /**
   * Process manual entry through canonical pipeline
   */
  async processManualEntry(
    legacyPayload: any,
    context: {
      userId: string;
      organizationId: string;
      businessUnitId?: string;
      facilityId?: string;
      assetId?: string;
      emissionSourceId?: string;
      requestedBy: string;
      idempotencyKey?: string;
      reportingPeriodId?: string;
      metadata?: Record<string, unknown>;
    }
  ): Promise<{
    success: boolean;
    ingestionId: string;
    calculation?: any;
    activity?: any;
    errors: any[];
    warnings: any[];
    inputHash: string;
    calculationHash: string;
    provenance: any;
    inputHashMatch?: boolean;
    calculationHashMatch?: boolean;
  }> {
    // 1. Create canonical ingestion request
    const request = this.createIngestionRequest(legacyPayload, context);
    
    // 2. Validate request structure
    const requestValidation = this.ingestionEngine.validateRequest(request);
    if (!requestValidation.valid) {
      return {
        success: false,
        ingestionId: '',
        errors: requestValidation.errors.map(e => ({ code: 'INVALID_INGESTION_REQUEST', message: e })),
        warnings: [],
        inputHash: '',
        calculationHash: '',
        provenance: null
      };
    }

    // 3. Create ingestion job
    const job = await this.ingestionEngine.createJob(request);
    
    // 4. Create raw record for audit trail
    const rawRecord = this.ingestionEngine.createRawRecord(
      request.ingestionId!,
      'MANUAL',
      request.payload,
      {
        sourceReference: 'manual-entry',
        sourceSystem: 'manual-entry-api'
      }
    );

    // 5. Create parsed candidate from mapped payload
    const payload = request.payload as any;
    const candidate = this.ingestionEngine.createParsedCandidate(
      request.ingestionId!,
      'raw-record-placeholder', // Will be replaced after raw record persistence
      {
        activityType: payload.activityType,
        quantity: payload.quantity,
        unit: payload.unit,
        activityDate: payload.activityDate,
        scope: payload.scope,
        ghgpCategory: payload.ghgpCategory,
        geography: payload.geography,
        region: payload.region,
        sector: payload.sector,
        methodology: payload.methodologyId,
        methodologyVersion: payload.methodologyVersion,
        qualityTier: payload.qualityTier,
        factorCode: payload.factorCode,
        factorVersionId: payload.factorVersionId,
        calculationMethod: payload.calculationMethod,
        formulaId: payload.formulaId,
        formulaVersion: payload.formulaVersion
      },
      { score: 1.0, level: 'HIGH', source: 'EXACT' },
      { source: 'manual-entry' }
    );

    // 6. Validate candidate
    const candidateValidation = this.ingestionEngine.validateCandidate(candidate);
    if (!candidateValidation.valid) {
      return {
        success: false,
        ingestionId: request.ingestionId!,
        errors: candidateValidation.errors.map(e => ({ code: 'VALIDATION_FAILED', message: e })),
        warnings: [],
        inputHash: '',
        calculationHash: '',
        provenance: null
      };
    }

    // 6. Run through canonical pipeline
    try {
      // Use the ActivityNormalizationEngine to normalize
      const rawInput: RawActivityInput = {
        date: request.payload.activityDate,
        activity: request.payload.activityType,
        quantity: request.payload.quantity,
        unit: request.payload.unit,
        scope: request.payload.scope,
        category: request.payload.ghgpCategory,
        methodologyId: request.payload.methodologyId,
        methodologyVersion: request.payload.methodologyVersion,
        qualityTier: request.payload.qualityTier,
        evidenceIds: [],
        facilityId: request.payload.facilityId,
        assetId: request.payload.assetId,
        emissionSourceId: request.payload.emissionSourceId,
        buId: request.payload.businessUnitId,
        periodId: request.payload.periodId,
        methodologyVersionId: request.payload.methodologyVersionId,
        factorVersionId: request.payload.factorVersionId,
        factorCode: request.payload.factorCode,
        geography: request.payload.geography,
        sector: request.payload.sector,
        calculationMethod: request.payload.calculationMethod,
        formulaId: request.payload.formulaId,
        formulaVersion: request.payload.formulaVersion,
        metadata: request.payload.metadata,
        requestedBy: 'manual-entry',
        requestedAt: new Date().toISOString()
      };

      const normalizationResult = await this.normalizationEngine.normalize(rawInput);
      
      if (!normalizationResult.success) {
        return {
          success: false,
          ingestionId: request.ingestionId!,
          errors: normalizationResult.errors.map(e => ({ code: e.code, message: e.message })),
          warnings: normalizationResult.warnings,
          inputHash: '',
          calculationHash: '',
          provenance: null
        };
      }

      const normalizedActivity = normalizationResult.activity!;

      // 7. Calculate using CalculationEngine
      const calcRequest: any = {
        calculationId: '',
        idempotencyKey: '',
        organizationId: '',
        businessUnitId: '',
        facilityId: '',
        assetId: '',
        emissionSourceId: '',
        activityDate: request.payload.activityDate,
        geography: request.payload.geography || 'INDIA',
        sector: request.payload.sector || 'ALL',
        methodologyId: request.payload.methodologyId,
        methodologyVersion: request.payload.methodologyVersion,
        qualityTier: request.payload.qualityTier,
        calculationMethod: request.payload.calculationMethod,
        formulaId: request.payload.formulaId,
        formulaVersion: request.payload.formulaVersion,
        metadata: request.payload.metadata,
        requestedBy: 'manual-entry',
        requestedAt: new Date().toISOString(),
        activityType: normalizedActivity.activityType,
        ghgpScope: normalizedActivity.scope,
        ghgpCategory: normalizedActivity.ghgpCategoryCode,
        quantity: new Decimal(normalizedActivity.normalizedQuantity),
        unit: normalizedActivity.normalizedUnit,
        factor: {
          factorId: normalizedActivity.factorResolution!.factorId,
          factorVersionId: normalizedActivity.factorResolution!.factorVersionId,
          factorCode: normalizedActivity.factorResolution!.factorCode,
          factorValue: new Decimal(normalizedActivity.factorResolution!.factorValue),
          unitNumerator: normalizedActivity.factorResolution!.factorUnitNumerator,
          unitDenominator: normalizedActivity.factorResolution!.factorUnitDenominator,
          source: normalizedActivity.factorResolution!.source,
          sourceVersion: normalizedActivity.factorResolution!.sourceVersion,
          publisher: normalizedActivity.factorResolution!.publisher,
          geography: normalizedActivity.factorResolution!.geography,
          region: normalizedActivity.factorResolution!.region,
          sector: normalizedActivity.factorResolution!.sector,
          scope: normalizedActivity.scope,
          category: normalizedActivity.activityType,
          methodology: normalizedActivity.factorResolution!.methodology,
          methodologyVersion: normalizedActivity.factorResolution!.methodologyVersion,
          effectiveFrom: normalizedActivity.factorResolution!.effectiveFrom,
          effectiveTo: normalizedActivity.factorResolution!.effectiveTo,
          provenance: {
            publisher: normalizedActivity.factorResolution!.provenance.publisher,
            sourceDocumentUrl: normalizedActivity.factorResolution!.provenance.sourceDocumentUrl,
            methodology: normalizedActivity.factorResolution!.provenance.methodology,
            gwpBasis: normalizedActivity.factorResolution!.provenance.gwpBasis,
            uncertaintyPct: normalizedActivity.factorResolution!.provenance.uncertaintyPct,
            qualityRating: normalizedActivity.factorResolution!.provenance.qualityRating
          },
          status: 'ACTIVE'
        },
        activityId: '',
        ghgpScope: normalizedActivity.scope,
        ghgpCategory: normalizedActivity.ghgpCategoryCode,
        quantity: new Decimal(normalizedActivity.normalizedQuantity),
        unit: normalizedActivity.normalizedUnit,
      };

      const calculation = await this.calculate(calcRequest);
      
      // Compare with client-provided values if provided (for audit only)
      const clientProvided = request.payload.clientProvided;
      const clientCo2eMatch = clientProvided.co2e !== null && 
        Math.abs(clientProvided.co2e - calculation.calculatedValue.toNumber()) < 0.001;
      const clientFactorMatch = clientProvided.factor !== null &&
        Math.abs(clientProvided.factor - normalizedActivity.factorResolution!.factorValue.toNumber()) < 0.001;

      return {
        success: true,
        ingestionId: request.ingestionId!,
        calculation,
        activity: normalizedActivity,
        errors: [],
        warnings: [],
        inputHash: calculation.inputHash,
        calculationHash: calculation.calculationHash,
        provenance: calculation.provenance,
        inputHashMatch: clientCo2eMatch,
        calculationHashMatch: clientFactorMatch
      };
    } catch (error: any) {
      return {
        success: false,
        ingestionId: '',
        errors: [{ code: 'INGESTION_FAILED', message: error.message }],
        warnings: [],
        inputHash: '',
        calculationHash: '',
        provenance: null
      };
    }
  }
}

export default ManualEntryAdapter;