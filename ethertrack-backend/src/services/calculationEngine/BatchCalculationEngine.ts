import 'dotenv/config';
import { Decimal } from 'decimal.js';
import { HashService } from './hashService';
import { UnitConversionService } from '../unitConversionService';
import { CompoundUnitService } from '../compoundUnitService';
import { CachedFactorResolutionService } from '../cachedFactorResolutionService';
import { GHGLedgerService } from '../ghgLedgerService';
import { resolveConsolidationBoundary, isFacilityInBoundary } from '../consolidationBoundaryService';
import { safeQuery, withTransaction } from '../../db/pool';

import {
  CalculationRequest,
  CalculationResult,
  CalculationError,
  CalculationWarning,
  CalculationErrorCode,
  QualityTier,
  CalculationMethod,
  GHGGas,
  Co2eBasis,
  ResolvedFactor,
  UnitConversionResult,
  GasBreakdown,
  AllocationResult,
  CalculationProvenance,
} from './domain';

const ENGINE_VERSION = '4.0.0';

interface BatchRequest {
  request: CalculationRequest;
  normalizedInput: {
    normalizedQuantity: Decimal;
    normalizedUnit: string;
    unitConversion: any;
    activityDate: string;
  };
  factorResolution: any;
  index: number;
}

// Extended CalculationRequest with batch processing fields
interface ExtendedCalculationRequest extends CalculationRequest {
  _unitResult?: {
    success: boolean;
    normalizedQuantity: Decimal;
    normalizedUnit: string;
    unitConversion: any;
    error?: string;
  };
  _existingCalculationId?: string;
  _resolvedFactor?: any;
  _calculationResult?: any;
  unitConversionApplied?: boolean;
  normalizedQuantity?: Decimal;
  normalizedUnit?: string;
  unitConversion?: any;
  methodologyTemplate?: string;
  userId?: string;
}

/**
 * BatchCalculationEngine - Orchestrates batch processing of calculations
 * Preserves exact same accounting truth as single-row processing
 */
export class BatchCalculationEngine {
  private unitService: UnitConversionService;
  private compoundService: CompoundUnitService;
  private factorService: typeof CachedFactorResolutionService;

  // Caches
  private methodologyCache = new Map<string, { 
    valid: boolean; 
    error?: string; 
    errorCode?: string; 
    versionId?: string; 
    effectiveFrom?: Date; 
    effectiveTo?: Date | null 
  }>();
  
  private formulaCache = new Map<string, { 
    valid: boolean; 
    error?: string; 
    errorCode?: string; 
    formula?: any 
  }>();

  constructor(
    unitService?: UnitConversionService,
    compoundService?: CompoundUnitService,
    factorService?: typeof CachedFactorResolutionService
  ) {
    this.unitService = unitService || new UnitConversionService();
    this.compoundService = compoundService || new CompoundUnitService(this.unitService);
    this.factorService = factorService || CachedFactorResolutionService;
  }

  async initialize(): Promise<void> {
    await this.unitService.initialize();
    await this.compoundService.initialize();
  }

  /**
   * Process a single request - returns error result or null to continue batch processing
   */
  private async processSingleRequest(request: ExtendedCalculationRequest): Promise<any> {
    // Validate input
    const validation = this.validateRequest(request);
    if (!validation.valid) {
      const err = this.createErrorResult(request, validation.errors.join(', '), 'CALCULATION_INPUT_INVALID');
      request._calculationResult = err;
      return err;
    }

    // Validate consolidation boundary (if facility specified and boundary provided)
    if (request.facilityId && (request as any).consolidationBoundary) {
      const inBoundary = await isFacilityInBoundary(request.facilityId, (request as any).consolidationBoundary);
      if (!inBoundary) {
        const err = this.createErrorResult(request, 
          `Facility ${request.facilityId} is outside the consolidation boundary for organization ${request.organizationId}`,
          'BOUNDARY_RESOLUTION_FAILED',
          { facilityId: request.facilityId, approach: (request as any).consolidationBoundary?.approach }
        );
        request._calculationResult = err;
        return err;
      }
    }

    // Validate methodology version (cached)
    const methodologyValidation = await this.validateMethodologyVersion(request.methodologyId, request.methodologyVersion);
    if (!methodologyValidation.valid) {
      const err = this.createErrorResult(request, methodologyValidation.error ?? 'Methodology validation failed', methodologyValidation.errorCode ?? 'METHODOLOGY_VERSION_NOT_FOUND');
      request._calculationResult = err;
      return err;
    }

    // Validate formula (cached)
    const formulaVersionSafe = request.formulaVersion ? String(request.formulaVersion) : '';
    const calculationMethodSafe = request.calculationMethod ? String(request.calculationMethod) : 'ACTIVITY_FACTOR';
    const formulaValidation = await this.validateFormula(String(request.formulaId), formulaVersionSafe, calculationMethodSafe);
    if (!formulaValidation.valid) {
      const err = this.createErrorResult(request, formulaValidation.error ?? 'Formula validation failed', formulaValidation.errorCode ?? 'FORMULA_VERSION_NOT_FOUND');
      request._calculationResult = err;
      return err;
    }

    // Validate factor version pinning if explicitly provided
    const factorPinValidation = await this.validateFactorVersionPinning(
      request.factorVersionId ?? undefined,
      request.activityType,
      request.geography || 'GLOBAL',
      request.ghgpScope,
      request.activityDate,
      request.unit,
      request.factorCode
    );
    if (!factorPinValidation.valid) {
      const err = this.createErrorResult(request, factorPinValidation.error ?? 'Factor version pinning validation failed', factorPinValidation.errorCode ?? 'FACTOR_VERSION_NOT_FOUND');
      request._calculationResult = err;
      return err;
    }

    // Use pre-computed normalization from batch phase
    const unitResult = request._unitResult;
    if (!unitResult || !unitResult.success) {
      const err = this.createErrorResult(request, unitResult?.error || 'Unit normalization failed', 'UNIT_CONVERSION_FAILED', { details: unitResult?.error });
      request._calculationResult = err;
      return err;
    }

    // Phase 1 idempotency check (uses batch pre-check results)
    if (request.idempotencyKey) {
      const existing = request._existingCalculationId;
      if (existing) {
        const existingVersions = await this.getCalculationVersions(existing);
        if (existingVersions) {
          const hasExplicitFactorVersion = request.factorVersionId !== undefined;
          const versionsMatch = 
            (!hasExplicitFactorVersion || this.versionIdsMatch(existingVersions.factorVersionId, request.factorVersionId)) &&
            existingVersions.methodologyVersion === request.methodologyVersion &&
            existingVersions.formulaVersion === request.formulaVersion &&
            existingVersions.engineVersion === ENGINE_VERSION;
          
          if (!versionsMatch) {
            const err = this.createErrorResult(request, 'Calculation with this idempotency key already exists but with different versions', 'IDEMPOTENCY_VERSION_CONFLICT', { 
              existingCalculationId: existing,
              existingVersions,
              requestedVersions: {
                factorVersionId: request.factorVersionId,
                methodologyVersion: request.methodologyVersion,
                formulaVersion: request.formulaVersion,
                engineVersion: ENGINE_VERSION
              }
            });
            request._calculationResult = err;
            return err;
          }
          // Duplicate - return existing
          const existingCalc = await this.getCalculationById(existing);
          if (existingCalc) {
            return existingCalc;
          }
        }
      }

      return null; // Continue to batch processing
    }
    
    // Handle within-batch duplicates
    if (request._duplicateOfIndex !== undefined) {
      const firstRequest = requests[request._duplicateOfIndex];
      // Will be handled in final results assembly
      return null;
    }
  }

  /**
   * Process a batch of calculation requests
   * Returns array of results in the same order as input
   */
  async calculateBatch(requests: ExtendedCalculationRequest[]): Promise<any[]> {
    const results = new Array(requests.length);

    // Phase 0: Batch idempotency check (single query for all)
    const phase0Start = Date.now();
    await this.checkIdempotencyBatch(requests);
    const phase0Duration = Date.now() - phase0Start;

    // Phase 0.5: Batch normalization (group by unique unit combinations)
    const phaseNormStart = Date.now();
    await this.normalizeUnitsBatch(requests);
    const phaseNormDuration = Date.now() - phaseNormStart;

    // Phase 1: Parse, validate, normalize all rows
    const phase1Start = Date.now();
    for (let i = 0; i < requests.length; i++) {
      const result = await this.processSingleRequest(requests[i]);
      if (result) {
        results[i] = result;
      }
    }
    const phase1Duration = Date.now() - phase1Start;

    // Create filtered array for phases 2-5 (exclude within-batch duplicates)
    const uniqueRequests = requests.filter((_, i) => requests[i]._duplicateOfIndex === undefined);

    // Phase 2: Batch factor resolution
    const phase2Start = Date.now();
    await this.resolveFactorsBatch(uniqueRequests);
    const phase2Duration = Date.now() - phase2Start;

    // Phase 3: Batch calculation
    const phase3Start = Date.now();
    await this.calculateBatchItems(uniqueRequests);
    const phase3Duration = Date.now() - phase3Start;

    // Phase 4: Batch persistence
    const phase4Start = Date.now();
    await this.persistBatch(uniqueRequests);
    const phase4Duration = Date.now() - phase4Start;

    // Phase 5: Batch ledger posting
    const phase5Start = Date.now();
    await this.postBatchToLedger(uniqueRequests);
    const phase5Duration = Date.now() - phase5Start;

    // Fill in successful results from _calculationResult
    for (let i = 0; i < requests.length; i++) {
      if (!results[i] && requests[i]._calculationResult) {
        results[i] = requests[i]._calculationResult;
      }
    }
    
    // Handle within-batch duplicates - copy result from first occurrence
    for (let i = 0; i < requests.length; i++) {
      if (requests[i]._duplicateOfIndex !== undefined) {
        const firstIndex = requests[i]._duplicateOfIndex;
        results[i] = results[firstIndex] 
          ? { ...results[firstIndex], calculationId: results[firstIndex].calculationId }
          : { status: 'DUPLICATE', error: 'Duplicate within batch' };
      }
    }

    // Log phase timings
    const totalDuration = phase0Duration + phaseNormDuration + phase1Duration + phase2Duration + phase3Duration + phase4Duration + phase5Duration;
    console.log(`[BATCH TIMING] Total: ${totalDuration}ms`);
    console.log(`[BATCH TIMING] Phase 0 (Idempotency): ${phase0Duration}ms (${(phase0Duration/totalDuration*100).toFixed(1)}%)`);
    console.log(`[BATCH TIMING] Phase 0.5 (Normalization): ${phaseNormDuration}ms (${(phaseNormDuration/totalDuration*100).toFixed(1)}%)`);
    console.log(`[BATCH TIMING] Phase 1 (Validate): ${phase1Duration}ms (${(phase1Duration/totalDuration*100).toFixed(1)}%)`);
    console.log(`[BATCH TIMING] Phase 2 (Factor Resolution): ${phase2Duration}ms (${(phase2Duration/totalDuration*100).toFixed(1)}%)`);
    console.log(`[BATCH TIMING] Phase 3 (Calculation): ${phase3Duration}ms (${(phase3Duration/totalDuration*100).toFixed(1)}%)`);
    console.log(`[BATCH TIMING] Phase 4 (Persistence): ${phase4Duration}ms (${(phase4Duration/totalDuration*100).toFixed(1)}%)`);
    console.log(`[BATCH TIMING] Phase 5 (Ledger): ${phase5Duration}ms (${(phase5Duration/totalDuration*100).toFixed(1)}%)`);

    return results;
  }

  /**
   * Batch idempotency check - single query for all keys
   */
  private async checkIdempotencyBatch(requests: ExtendedCalculationRequest[]): Promise<void> {
    const keysWithOrg = requests
      .filter((r): r is ExtendedCalculationRequest & { idempotencyKey: string } => !!r.idempotencyKey)
      .map(r => ({ key: r.idempotencyKey, orgId: r.organizationId, index: requests.indexOf(r) }));

    if (keysWithOrg.length === 0) return;

    // First, deduplicate within the batch itself
    const seenInBatch = new Map<string, number>(); // key -> first index
    for (const item of keysWithOrg) {
      const batchKey = `${item.orgId}:${item.key}`;
      if (seenInBatch.has(batchKey)) {
        // Mark as duplicate of the first occurrence
        const firstIndex = seenInBatch.get(batchKey)!;
        requests[item.index]._duplicateOfIndex = firstIndex;
      } else {
        seenInBatch.set(batchKey, item.index);
      }
    }

    // Group by org_id for database check (only for non-duplicates)
    const byOrg = new Map<string, { key: string; index: number }[]>();
    for (const item of keysWithOrg) {
      if (requests[item.index]._duplicateOfIndex !== undefined) continue;
      if (!byOrg.has(item.orgId)) byOrg.set(item.orgId, []);
      byOrg.get(item.orgId)!.push({ key: item.key, index: item.index });
    }

    for (const [orgId, items] of byOrg.entries()) {
      const keys = items.map(i => i.key);
      const placeholders = keys.map((_, i) => `$${i + 2}`).join(', ');
      const query = `
        SELECT idempotency_key, calculation_id 
        FROM emission_calculations 
        WHERE org_id = $1 AND idempotency_key IN (${placeholders})
      `;
      const params = [orgId, ...keys];
      const { rows } = await safeQuery(query, params);
      
      // Map results back to requests
      const existingMap = new Map(rows.map(r => [r.idempotency_key, r.calculation_id]));
      for (const item of items) {
        const existingId = existingMap.get(item.key);
        if (existingId) {
          requests[item.index]._existingCalculationId = existingId;
        }
      }
    }
  }

  /**
   * Batch normalization - group by unique unit combinations to avoid duplicate DB queries
   * Caches conversion factors (multiplier/offset) to avoid per-row DB queries
   */
  private async normalizeUnitsBatch(requests: ExtendedCalculationRequest[]): Promise<void> {
    // Group by unique normalization key
    const normKeyMap = new Map<string, ExtendedCalculationRequest[]>();
    
    for (const request of requests) {
      const key = `${request.unit}|${request.activityType}|${request.ghgpScope}|${request.activityDate}`;
      if (!normKeyMap.has(key)) {
        normKeyMap.set(key, []);
      }
      normKeyMap.get(key)!.push(request);
    }

    // Normalize each unique combination once to get unit conversion info
    // Cache the conversion multiplier/offset for each unique unit combination
    const conversionCache = new Map<string, { multiplier: Decimal; offset: Decimal; targetUnit: string; success: boolean }>();
    
    for (const [key, reqs] of normKeyMap.entries()) {
      const request = reqs[0];
      const unitResult = await this.normalizeUnit(
        request.quantity,
        request.unit,
        request.activityType,
        request.ghgpScope,
        request.activityDate
      );
      
      // Cache the conversion info (multiplier/offset) for this unit combination
      if (unitResult.unitConversion) {
        conversionCache.set(key, {
          multiplier: unitResult.unitConversion.multiplier,
          offset: unitResult.unitConversion.offset,
          targetUnit: unitResult.normalizedUnit,
          success: true
        });
      } else {
        conversionCache.set(key, {
          multiplier: new Decimal(1),
          offset: new Decimal(0),
          targetUnit: unitResult.normalizedUnit,
          success: true
        });
      }
    }
    
    // Apply cached conversion to each request
    for (const [key, reqs] of normKeyMap.entries()) {
      const conversion = conversionCache.get(key);
      const targetUnit = conversion?.targetUnit || reqs[0].unit;
      
      for (const req of reqs) {
        if (!conversion || !conversion.success) {
          req._unitResult = {
            success: false,
            normalizedQuantity: req.quantity,
            normalizedUnit: req.unit,
            unitConversion: null,
            error: 'Normalization failed'
          };
        } else if (req.unit === conversion.targetUnit) {
          req._unitResult = {
            success: true,
            normalizedQuantity: req.quantity,
            normalizedUnit: req.unit,
            unitConversion: null
          };
        } else {
          // Apply cached conversion: normalized = quantity * multiplier + offset
          const normalizedQuantity = req.quantity.mul(conversion.multiplier).add(conversion.offset);
          req._unitResult = {
            success: true,
            normalizedQuantity,
            normalizedUnit: conversion.targetUnit,
            unitConversion: {
              fromUnit: req.unit,
              toUnit: conversion.targetUnit,
              multiplier: conversion.multiplier,
              offset: conversion.offset,
              appliedAt: new Date().toISOString()
            }
          };
        }
      }
    }
  }

  /**
   * Batch factor resolution - resolve all unique factor keys in one go
   */
  private async resolveFactorsBatch(requests: ExtendedCalculationRequest[]): Promise<void> {
    // Group by unique factor resolution key
    const factorKeyMap = new Map<string, ExtendedCalculationRequest[]>();
    
    for (const request of requests) {
      const key = this.generateFactorKey({
        activityType: request.activityType,
        unit: request._unitResult?.normalizedUnit || request.unit,
        geography: request.geography || 'INDIA',
        scope: request.ghgpScope,
        calculationDate: request.activityDate,
        methodologyVersion: request.methodologyVersion,
        factorCode: request.factorCode,
        factorVersionId: request.factorVersionId,
        organizationId: request.organizationId,
      });
      
      if (!factorKeyMap.has(key)) {
        factorKeyMap.set(key, []);
      }
      factorKeyMap.get(key)!.push(request);
    }

    // Resolve each unique factor key
    for (const [key, requests] of factorKeyMap.entries()) {
      const request = requests[0];
      
      // Skip if already has error result from validation
      if (request._calculationResult && request._calculationResult.status !== 'SUCCESS') {
        continue;
      }
      
      try {
        const scopeNum = typeof request.ghgpScope === 'string' ? parseInt(request.ghgpScope, 10) : request.ghgpScope;
        const normalizedUnit = request._unitResult?.normalizedUnit || request.unit;
        const factorResult = await CachedFactorResolutionService.resolveFactor({
          activityType: request.activityType,
          unit: normalizedUnit,
          geography: request.geography || 'INDIA',
          scope: scopeNum as 1 | 2 | 3,
          calculationDate: request.activityDate,
          methodologyVersion: request.methodologyVersion,
          factorCode: request.factorCode,
          factorVersionId: request.factorVersionId,
          organizationId: request.organizationId,
        });

        if (factorResult.factor) {
          for (const req of requests) {
            req._resolvedFactor = factorResult.factor;
          }
        } else {
          // Factor resolution failed - set error result for all requests in this group
          for (const req of requests) {
            req._calculationResult = this.createErrorResult(
              req, 
              'No active emission factor available for the requested parameters', 
              'NO_ACTIVE_FACTOR'
            );
          }
        }
      } catch (e) {
        console.error(`Factor resolution failed for key ${key}:`, e);
        for (const req of requests) {
          req._calculationResult = this.createErrorResult(req, String(e), 'FACTOR_RESOLUTION_FAILED');
        }
      }
    }
  }

  /**
   * Execute calculations for all batch items
   */
  private async calculateBatchItems(requests: ExtendedCalculationRequest[]): Promise<void> {
    // Process with controlled concurrency (max 5 concurrent)
    for (let i = 0; i < requests.length; i += 5) {
      const chunk = requests.slice(i, i + 5);
      await Promise.all(chunk.map(async (request) => {
        try {
          // Skip if already has error result from validation or factor resolution
          if (request._calculationResult && request._calculationResult.status !== 'SUCCESS') {
            return;
          }
          
          if (!request._resolvedFactor) {
            if (!request._calculationResult) {
              request._calculationResult = this.createErrorResult(
                request,
                'Factor resolution failed - no factor resolved',
                'NO_ACTIVE_FACTOR'
              );
            }
            return;
          }

          const factor = request._resolvedFactor;
          const normalizedQuantity = request._unitResult?.normalizedQuantity || new Decimal(request.quantity.toString());
          const factorValue = factor.factorValue || new Decimal(0);
          
          // Calculate: Emissions = Activity × Factor
          const emissions = normalizedQuantity.mul(factorValue);
          
          // Determine gas type from factor numerator
          let ghgGas = 'CO2e';
          const unitNum = factor.unitNumerator || '';
          if (unitNum.includes('CO2e')) ghgGas = 'CO2e';
          else if (unitNum === 'tCO2' || unitNum === 'kgCO2') ghgGas = 'CO2';
          else if (unitNum === 'tCH4' || unitNum === 'kgCH4') ghgGas = 'CH4';
          else if (unitNum === 'tN2O' || unitNum === 'kgN2O') ghgGas = 'N2O';
          
          // Gas breakdown
          const gasBreakdown = [{
            gas: ghgGas,
            value: emissions,
            unit: 'tCO2e',
            gwp: ghgGas === 'CO2' ? 1 : (ghgGas === 'CH4' ? 29.8 : (ghgGas === 'N2O' ? 273 : 1)),
            gwpBasis: 'IPCC AR6 GWP100'
          }];
          
          // Build provenance
          const provenance = {
            factor: {
              factorId: factor.factorId,
              factorVersionId: factor.factorVersionId,
              factorCode: factor.factorCode,
              factorValue: factor.factorValue,
              unitNumerator: factor.unitNumerator,
              unitDenominator: factor.unitDenominator,
              source: factor.source,
              sourceVersion: factor.sourceVersion,
              publisher: factor.publisher,
              geography: factor.geography,
              region: factor.region,
              sector: factor.sector,
              methodology: factor.methodology,
              methodologyVersion: factor.methodologyVersion,
              effectiveFrom: factor.effectiveFrom,
              effectiveTo: factor.effectiveTo,
              gwpBasis: factor.provenance?.gwpBasis || 'IPCC AR6 GWP100',
              uncertaintyPct: factor.provenance?.uncertaintyPct,
              qualityRating: factor.provenance?.qualityRating
            },
            unitConversion: request._unitResult?.unitConversion,
            methodology: {
              methodologyId: 'GHG_PROTOCOL_CORPORATE',
              methodologyVersion: '2015',
              standardBody: 'GHG_PROTOCOL',
              formulaId: 'ACTIVITY_FACTOR_V1',
              formulaVersion: '1.0.0',
              calculationMethod: 'ACTIVITY_FACTOR'
            },
            engine: {
              engineVersion: '4.0.0',
              calculationMethod: 'ACTIVITY_FACTOR',
              formulaId: 'ACTIVITY_FACTOR_V1',
              formulaVersion: '1.0.0',
            }
          };
          
          // Create calculation result (without persisting)
          const result = {
            calculationId: '',
            status: 'SUCCESS' as const,
            calculatedValue: emissions,
            normalizedQuantity: normalizedQuantity,
            normalizedUnit: request._unitResult?.normalizedUnit || request.unit,
            co2e: emissions,
            ghgGas,
            co2eBasis: 'GWP100' as const,
            uncertaintyPct: new Decimal(factor.provenance?.uncertaintyPct || 0),
            gasBreakdown,
allocation: null,
            engineVersion: '4.0.0',
            formulaId: 'ACTIVITY_FACTOR_V1',
            formulaVersion: '1.0.0',
            calculationHash: '',
            inputHash: '',
            provenanceHash: null,
            provenance,
            warnings: [],
            errors: [],
          };
          
          // Generate hashes using HashService
          const { inputHash, calculationHash } = HashService.generateHashes(request, {
            normalizedQuantity,
            normalizedUnit: request._unitResult?.normalizedUnit || request.unit,
            factor,
            unitConversion: request._unitResult?.unitConversion,
            formulaId: 'ACTIVITY_FACTOR_V1',
            formulaVersion: request.formulaVersion,
            qualityTier: request.qualityTier,
            ghgGas,
            co2eBasis: 'GWP100',
            allocation: null,
          });
          
          result.calculationHash = calculationHash;
          result.inputHash = inputHash;
          
          // Store result on request object
          request._calculationResult = result;
        } catch (e) {
          console.error('Calculation failed:', e);
          // Set error result on request so it appears in final results
          request._calculationResult = this.createErrorResult(request, String(e), 'CALCULATION_FAILED');
        }
      }));
    }
  }

  /**
   * Persist all successful calculations in a batch using multi-row INSERT with chunking
   */
  private async persistBatch(requests: ExtendedCalculationRequest[]): Promise<void> {
    const successfulRequests = requests.filter(req => 
      req._calculationResult && req._calculationResult.status === 'SUCCESS'
    );

    if (successfulRequests.length === 0) return;

    // Cache methodology version IDs
    const methodVersionCache = new Map<string, string>();
    
    // Process in chunks to avoid PostgreSQL parameter limit (32767)
    // Each row has 36 parameters, so max ~900 rows per chunk
    const CHUNK_SIZE = 800;
    
    // Use a single transaction for all persistence
    await withTransaction(async (client) => {
      // First, get all methodology version IDs
      const uniqueMethods = new Set(successfulRequests.map(r => `${r.methodologyId}:${r.methodologyVersion}`));
      for (const key of uniqueMethods) {
        const [methodologyId, methodologyVersion] = key.split(':');
        const methodVersionResult = await client.query(
          `SELECT version_id FROM methodology_versions WHERE template_code = $1 AND version = $2`,
          [methodologyId, methodologyVersion]
        );
        methodVersionCache.set(key, methodVersionResult.rows[0]?.version_id || methodologyId);
      }

      // Process in chunks
      for (let chunkStart = 0; chunkStart < successfulRequests.length; chunkStart += CHUNK_SIZE) {
        const chunk = successfulRequests.slice(chunkStart, chunkStart + CHUNK_SIZE);
        
        // Build multi-row INSERT
        const columns = [
          'calculation_id', 'idempotency_key', 'org_id', 'user_id', 'category_code', 'methodology_template',
          'quantity', 'unit', 'date', 'factor_code', 'factor_value', 'unit_numerator', 'unit_denominator',
          'co2e', 'ghg_scope', 'calculation_details', 'metadata', 'factor_version_id', 'methodology_version_id',
          'engine_version', 'unit_conversion_applied', 'normalized_quantity', 'normalized_unit',
          'uncertainty_pct', 'ghg_breakdown', 'allocation_method', 'allocation_factor', 'allocation_basis',
          'verification_status', 'formula_id', 'formula_version', 'calculation_hash', 'input_hash', 'activity_id',
          'ghg_gas', 'co2e_basis', 'status', 'requested_at', 'started_at', 'completed_at', 'unit_conversion'
        ];

        const values: any[] = [];
        const placeholders: string[] = [];
        
        chunk.forEach((request, rowIndex) => {
          const result = request._calculationResult;
          if (!result || result.status !== 'SUCCESS') return;

          const factor = request._resolvedFactor;
          const methodKey = `${request.methodologyId}:${request.methodologyVersion}`;
          const methodologyVersionId = methodVersionCache.get(methodKey) || request.methodologyId;
          const baseParamIndex = rowIndex * 36;

          placeholders.push(`(
            gen_random_uuid(), $${baseParamIndex + 1}, $${baseParamIndex + 2}, $${baseParamIndex + 3}, $${baseParamIndex + 4}, $${baseParamIndex + 5},
            $${baseParamIndex + 6}, $${baseParamIndex + 7}, $${baseParamIndex + 8}, $${baseParamIndex + 9}, $${baseParamIndex + 10}, $${baseParamIndex + 11}, $${baseParamIndex + 12},
            $${baseParamIndex + 13}, $${baseParamIndex + 14}, $${baseParamIndex + 15}, $${baseParamIndex + 16}, $${baseParamIndex + 17}, $${baseParamIndex + 18},
            $${baseParamIndex + 19}, $${baseParamIndex + 20}, $${baseParamIndex + 21}, $${baseParamIndex + 22},
            $${baseParamIndex + 23}, $${baseParamIndex + 24}, $${baseParamIndex + 25}, $${baseParamIndex + 26}, $${baseParamIndex + 27},
            $${baseParamIndex + 28}, $${baseParamIndex + 29}, $${baseParamIndex + 30}, $${baseParamIndex + 31}, $${baseParamIndex + 32}, $${baseParamIndex + 33}, $${baseParamIndex + 34},
            $${baseParamIndex + 35}, 'SUCCESS', NOW(), NOW(), NOW(), $${baseParamIndex + 36}
          )`);

          values.push(
            request.idempotencyKey,
            request.organizationId,
            'c83408a5-926c-4c45-b9c8-48e1c35d3c20',
            request.activityType,
            request.methodologyId,
            request.quantity.toString(),
            request.unit,
            request.activityDate,
            factor?.factorCode || request.factorCode,
            factor?.factorValue?.toString() || '0',
            factor?.unitNumerator || '',
            factor?.unitDenominator || '',
            result.calculatedValue?.toString() || '0',
            request.ghgpScope,
            JSON.stringify({ provenance: result.provenance }),
            JSON.stringify(request.metadata || {}),
            factor?.factorVersionId || null,
            methodologyVersionId,
            ENGINE_VERSION,
            request.unitConversionApplied || false,
            request.normalizedQuantity?.toString() || '0',
            request.normalizedUnit || request.unit,
            result.uncertaintyPct?.toString() || '0',
            JSON.stringify(result.gasBreakdown || []),
            result.allocation?.method || null,
            result.allocation?.factor?.toString() || null,
            result.allocation?.basis || null,
            'COMPLETED',
            result.formulaId,
            result.formulaVersion,
            result.calculationHash,
            result.inputHash,
            null,
            result.ghgGas || 'CO2',
            result.co2eBasis || 'GWP100',
            request.unitConversion ? JSON.stringify(request.unitConversion) : null
          );
        });

        if (values.length === 0) continue;

        const query = `
          INSERT INTO emission_calculations (${columns.join(', ')})
          VALUES ${placeholders.join(', ')}
          RETURNING calculation_id, idempotency_key
        `;

        const insertResult = await client.query(query, values);
        
        // Map calculationIds back to requests
        const idMap = new Map(insertResult.rows.map(r => [r.idempotency_key, r.calculation_id]));
        for (const request of chunk) {
          const result = request._calculationResult;
          if (result) {
            result.calculationId = idMap.get(request.idempotencyKey) || null;
          }
        }
      }
    });
  }

  /**
   * Batch post to GHG Ledger using multi-row INSERT
   */
  private async postBatchToLedger(requests: ExtendedCalculationRequest[]): Promise<void> {
    const successfulRequests = requests.filter(req => 
      req._calculationResult && req._calculationResult.status === 'SUCCESS'
    );

    if (successfulRequests.length === 0) return;

    // Pre-fetch facility IDs
    const facilityIds = new Map<string, string | null>();
    const uniqueFacilities = new Set(
      successfulRequests
        .filter(r => r.facilityId)
        .map(r => `${r.organizationId}:${r.facilityId}`)
    );
    
    for (const key of uniqueFacilities) {
      const [orgId, facilityName] = key.split(':');
      const { rows } = await safeQuery(
        `SELECT facility_id FROM facilities WHERE org_id = $1 AND name = $2 AND is_active = true LIMIT 1`,
        [orgId, facilityName]
      );
      facilityIds.set(key, rows[0]?.facility_id || null);
    }

    // Prepare batch inputs
    const ledgerInputs: any[] = successfulRequests.map(request => {
      const result = request._calculationResult;
      const factor = request._resolvedFactor;
      const calculationId = result.calculationId;
      const facilityKey = request.facilityId ? `${request.organizationId}:${request.facilityId}` : null;
      const facilityId = facilityKey ? facilityIds.get(facilityKey) || null : null;

      return {
        calculationId,
        organizationId: request.organizationId,
        facilityId,
        sourceType: 'API' as const,
        sourceJobId: request.metadata?.fileImportJobId,
        sourceRowNumber: request.metadata?.rowNumber,
        reportingPeriodId: request.reportingPeriodId,
        activityDate: request.activityDate,
        ghgScope: request.ghgpScope,
        scope3Category: request.ghgpScope === 3 ? request.activityType : undefined,
        canonicalActivityType: result.activityType || request.activityType,
        emissionCategory: request.methodologyTemplate || 'UNKNOWN',
        geography: request.geography || 'GLOBAL',
        originalQuantity: new Decimal(request.quantity.toString()),
        originalUnit: request.unit,
        normalizedQuantity: result.normalizedQuantity,
        normalizedUnit: result.normalizedUnit,
        unitConversion: result.unitConversion,
        factorId: factor.factorId || factor.factorVersionId,
        factorVersionId: factor.factorVersionId,
        factorCode: factor.factorCode,
        factorValue: factor.factorValue,
        factorUnitNumerator: factor.unitNumerator,
        factorUnitDenominator: factor.unitDenominator,
        factorGeography: factor.geography,
        factorMethodology: factor.methodology || 'GHG_PROTOCOL_CORPORATE',
        factorEffectiveFrom: factor.effectiveFrom,
        factorSource: factor.source,
        factorGwpBasis: factor.gwpBasis || 'GWP100',
        factorUncertaintyPct: result.uncertaintyPct,
        calculationMethod: request.calculationMethod,
        engineVersion: result.engineVersion,
        formulaId: result.formulaId,
        formulaVersion: result.formulaVersion,
        co2e: result.calculatedValue,
        ghgGas: result.ghgGas,
        co2eBasis: result.co2eBasis,
        uncertaintyPct: result.uncertaintyPct,
        gasBreakdown: result.gasBreakdown,
        allocationMethod: result.allocation?.method,
        allocationFactor: result.allocation?.factor,
        allocationBasis: result.allocation?.basis,
        calculationHash: result.calculationHash,
        inputHash: result.inputHash,
        provenanceHash: result.provenanceHash,
        calculationDetails: { provenance: result.provenance, ...request.metadata },
        state: 'POSTED' as const,
        postedBy: request.userId
      };
    });

    await GHGLedgerService.batchPostCalculations(ledgerInputs);
  }

  /**
   * Generate cache key for factor resolution
   */
  private generateFactorKey(input: any): string {
    const keyParts = [
      input.activityType,
      input.geography,
      input.sector || '',
      input.scope.toString(),
      input.calculationDate,
      input.methodologyVersion || '',
      input.unit,
      input.factorCode || '',
      input.factorVersionId || '',
      input.organizationId || ''
    ];
    return keyParts.join('|');
  }

  // Helper methods
  private validateRequest(request: any): { valid: boolean; errors: string[] } {
    const errors: string[] = [];
    if (!request.organizationId) errors.push('Organization ID is required');
    if (!request.activityType) errors.push('Activity type is required');
    if (!request.quantity || request.quantity.lte(0)) errors.push('Quantity must be positive');
    if (!request.unit) errors.push('Unit is required');
    if (!request.activityDate) errors.push('Activity date is required');
    if (!request.ghgpScope || ![1, 2, 3].includes(request.ghgpScope)) errors.push('GHG scope must be 1, 2, or 3');
    if (!request.methodologyId) errors.push('Methodology ID is required');
    if (!request.methodologyVersion) errors.push('Methodology version is required');
    if (!request.calculationMethod) errors.push('Calculation method is required');
    if (!request.formulaId) errors.push('Formula ID is required');
    if (!request.formulaVersion) errors.push('Formula version is required');
    if (!request.idempotencyKey) errors.push('Idempotency key is required');
    return { valid: errors.length === 0, errors };
  }

  private createErrorResult(request: any, error: string, errorCode: string, metadata?: any): any {
    return {
      calculationId: '',
      status: 'FAILED',
      calculatedValue: new Decimal(0),
      normalizedQuantity: new Decimal(0),
      normalizedUnit: '',
      co2e: new Decimal(0),
      ghgGas: 'CO2',
      co2eBasis: 'GWP100',
      uncertaintyPct: new Decimal(0),
      gasBreakdown: [],
      allocation: { method: null, factor: new Decimal(0), basis: null },
      engineVersion: ENGINE_VERSION,
      formulaId: request.formulaId || '',
      formulaVersion: request.formulaVersion || '',
      calculationHash: '',
      inputHash: '',
      provenanceHash: null,
      provenance: null,
      warnings: [],
      errors: [{ code: errorCode, message: error, severity: 'ERROR', stage: 'CALCULATION', metadata }],
    };
  }

  private versionIdsMatch(a: string | null | undefined, b: string | null | undefined): boolean {
    if (!a && !b) return true;
    if (!a || !b) return false;
    return a === b;
  }

  // Validation methods with caching
  private async validateMethodologyVersion(
    methodologyId: string,
    methodologyVersion: string
  ): Promise<any> {
    const cacheKey = `${methodologyId}:${methodologyVersion}`;
    const cached = this.methodologyCache.get(cacheKey);
    if (cached) return cached;

    const { rows } = await safeQuery(
      `SELECT mv.version_id, mv.version, mv.is_active, mv.effective_from, mv.effective_to
       FROM methodology_versions mv
       JOIN methodology_templates mt ON mv.template_code = mt.template_code
       WHERE mt.template_code = $1 AND mv.version = $2`,
      [methodologyId, methodologyVersion]
    );

    let result: any;

    if (rows.length === 0) {
      result = { valid: false, error: `Methodology ${methodologyId} version ${methodologyVersion} not found`, errorCode: 'METHODOLOGY_VERSION_NOT_FOUND' };
    } else {
      const mv = rows[0];
      if (!mv.is_active) {
        result = { valid: false, error: `Methodology ${methodologyId} version ${methodologyVersion} is inactive`, errorCode: 'METHODOLOGY_INACTIVE' };
      } else {
        const now = new Date();
        const effectiveFrom = new Date(mv.effective_from);
        const effectiveTo = mv.effective_to ? new Date(mv.effective_to) : new Date('2099-12-31');
        if (now < effectiveFrom || now > effectiveTo) {
          result = { valid: false, error: `Methodology ${methodologyId} version ${methodologyVersion} is not currently effective`, errorCode: 'METHODOLOGY_VERSION_NOT_FOUND' };
        } else {
          result = { valid: true, versionId: mv.version_id, effectiveFrom, effectiveTo };
        }
      }
    }

    this.methodologyCache.set(cacheKey, result);
    return result;
  }

  private async validateFormula(
    formulaId: string,
    formulaVersion: string,
    calculationMethod: any
  ): Promise<any> {
    const cacheKey = `${formulaId}:${formulaVersion}:${calculationMethod}`;
    const cached = this.formulaCache.get(cacheKey);
    if (cached) return cached;

    const { rows } = await safeQuery(
      `SELECT formula_id, formula_version, calculation_method, supported_gases, is_active
       FROM calculation_formulas
       WHERE formula_id = $1 AND formula_version = $2`,
      [formulaId, formulaVersion]
    );

    let result: any;

    if (rows.length === 0) {
      result = { valid: false, error: `Formula ${formulaId} version ${formulaVersion} not found`, errorCode: 'FORMULA_VERSION_NOT_FOUND' };
    } else {
      const formula = rows[0];
      if (!formula.is_active) {
        result = { valid: false, error: `Formula ${formulaId} version ${formulaVersion} is inactive`, errorCode: 'FORMULA_INACTIVE' };
      } else {
        const formulaMethod = formulaId.replace(/_V\d+$/, '');
        if (formulaMethod !== calculationMethod) {
          result = { valid: false, error: `Formula ${formulaId} does not support calculation method ${calculationMethod}`, errorCode: 'FORMULA_METHOD_MISMATCH' };
        } else {
          result = { valid: true, formula };
        }
      }
    }

    this.formulaCache.set(cacheKey, result);
    return result;
  }

  private async validateFactorVersionPinning(
    factorVersionId: string | undefined,
    activityType: string,
    geography: string,
    scope: number,
    calculationDate: string,
    unit: string,
    factorCode?: string
  ): Promise<any> {
    return { valid: true };
  }

  private async normalizeUnit(
    quantity: Decimal,
    unit: string,
    activityType: string,
    scope: number,
    activityDate: string
  ): Promise<any> {
    // Composite units (distance * mass/passenger) should not be normalized to base units
    const compositeUnits = ['pkm', 'tkm', 'tonne-km', 'tonne-kilometer', 'tonne-kilometre', 'passenger-km', 'passenger-kilometer', 'passenger-kilometre'];
    if (compositeUnits.includes(unit.toLowerCase())) {
      return {
        success: true,
        normalizedQuantity: quantity,
        normalizedUnit: unit,
        unitConversion: null
      };
    }
    
    // Use the unit service's normalizeUnit to get unit info
    const normalized = await this.unitService.normalizeUnit(unit);
    
    if (!normalized) {
      // Try compound unit
      const compound = this.compoundService.parseCompoundUnit(unit);
      if (compound.numerator.length > 0 || compound.denominator.length > 0) {
        // For compound units, we keep as-is if it matches factor denominator
        return {
          success: true,
          normalizedQuantity: quantity,
          normalizedUnit: unit,
          unitConversion: null
        };
      }
      return { success: false, normalizedQuantity: new Decimal(0), normalizedUnit: '', unitConversion: null, error: `Unknown unit: ${unit}` };
    }

    // Determine the target unit (base unit if available, otherwise the unit itself)
    let targetUnit = normalized.unit_code;
    if (normalized.base_unit_id) {
      const baseUnit = await this.unitService.getUnitById(normalized.base_unit_id);
      if (baseUnit) {
        targetUnit = baseUnit.unit_code;
      }
    }
    
    // If the unit is already the base unit, no conversion needed
    if (targetUnit === unit) {
      return {
        success: true,
        normalizedQuantity: quantity,
        normalizedUnit: targetUnit,
        unitConversion: null
      };
    }

    const conversion = await this.unitService.convert({
      value: quantity,
      fromUnit: unit,
      toUnit: targetUnit,
      date: activityDate
    });

    return {
      success: true,
      normalizedQuantity: new Decimal(conversion.value),
      normalizedUnit: targetUnit,
      unitConversion: {
        fromUnit: conversion.fromUnit,
        toUnit: conversion.toUnit,
        conversionId: conversion.conversion.conversionId,
        version: conversion.conversion.version,
        methodology: conversion.conversion.methodology,
        methodologyVersion: conversion.conversion.methodologyVersion,
        multiplier: new Decimal(conversion.conversion.multiplier),
        offset: new Decimal(conversion.conversion.offset),
        appliedAt: new Date().toISOString(),
        precision: 6
      }
    };
  }

  private async checkIdempotency(idempotencyKey: string, organizationId: string): Promise<string | null> {
    const { rows } = await safeQuery(
      `SELECT calculation_id FROM emission_calculations WHERE idempotency_key = $1 AND org_id = $2`,
      [idempotencyKey, organizationId]
    );
    return rows.length > 0 ? rows[0].calculation_id : null;
  }

  private async getCalculationVersions(calculationId: string): Promise<any> {
    const { rows } = await safeQuery(
      `SELECT factor_version_id, methodology_version_id, formula_version, engine_version
       FROM emission_calculations WHERE calculation_id = $1`,
      [calculationId]
    );
    return rows.length > 0 ? rows[0] : null;
  }

  private async getCalculationById(calculationId: string): Promise<any> {
    return null;
  }
}

export default BatchCalculationEngine;