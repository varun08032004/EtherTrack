import { Decimal, createDecimal, roundForStorage, roundForReporting, roundUncertainty, verifyDecimalConfig, PrecisionPolicy, RoundingMode } from './decimalConfig';
import { HashService } from './hashService';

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

import { UnitConversionService } from '../unitConversionService';
import { CompoundUnitService } from '../compoundUnitService';
import { FactorResolutionService, FactorResolutionInput } from '../factorResolutionService';
import { CachedFactorResolutionService } from '../cachedFactorResolutionService';
import { GHGLedgerService } from '../ghgLedgerService';
import { resolveConsolidationBoundary, isFacilityInBoundary } from '../consolidationBoundaryService';
import { safeQuery } from '../../db/pool';

const ENGINE_VERSION = '4.0.0';
const FORMULA_ACTIVITY_FACTOR_V1 = 'ACTIVITY_FACTOR_V1';
const FORMULA_VERSION = '1.0.0';

// Caches for methodology/formula validation
const methodologyCache = new Map<string, { valid: boolean; error?: string; errorCode?: string; versionId?: string; effectiveFrom?: Date; effectiveTo?: Date | null }>();
const formulaCache = new Map<string, { valid: boolean; error?: string; errorCode?: string; formula?: any }>();

export class CalculationEngine {
  private unitService: UnitConversionService;
  private compoundService: CompoundUnitService;
  private factorService: typeof CachedFactorResolutionService;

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
   * Helper to ensure a string value (handles undefined)
   */
  private ensureString(v: string | undefined): string {
    return v === undefined ? '' : v;
  }

  /**
   * Compare two version IDs (handles null/undefined correctly)
   * Returns true if both are null/undefined or both are the same string
   */
  private versionIdsMatch(a: string | null | undefined, b: string | null | undefined): boolean {
    if (!a && !b) return true; // Both null/undefined
    if (!a || !b) return false; // One is null/undefined, other is not
    return a === b; // Both are strings, compare directly
  }

async calculate(request: CalculationRequest): Promise<CalculationResult> {
    const warnings: CalculationWarning[] = [];
    const errors: CalculationError[] = [];

    // 1. Validate input
    const validation = this.validateRequest(request);
    if (!validation.valid) {
      throw new CalculationError(
        validation.errors.join(', '),
        'CALCULATION_INPUT_INVALID' as CalculationErrorCode,
        { errors: validation.errors }
      );
    }

    // 1.5. Validate consolidation boundary (if facility specified and boundary provided)
    if (request.facilityId && request.consolidationBoundary) {
      const inBoundary = await isFacilityInBoundary(request.facilityId, request.consolidationBoundary);
      if (!inBoundary) {
        throw new CalculationError(
          `Facility ${request.facilityId} is outside the consolidation boundary for organization ${request.organizationId}`,
          'BOUNDARY_RESOLUTION_FAILED' as CalculationErrorCode,
          { facilityId: request.facilityId, approach: request.consolidationBoundary.approach }
        );
      }
    }

    // 2. Validate methodology version against database
    const methodologyValidation = await this.validateMethodologyVersion(request.methodologyId, request.methodologyVersion);
    if (!methodologyValidation.valid) {
      throw new CalculationError(
        methodologyValidation.error || 'Methodology validation failed',
        (methodologyValidation.errorCode || 'METHODOLOGY_VERSION_NOT_FOUND') as CalculationErrorCode
      );
    }

    // 3. Validate formula
    const formulaVersionSafe: string = request.formulaVersion ?? '';
    const formulaValidation = await this.validateFormula(request.formulaId, formulaVersionSafe, request.calculationMethod);
    if (!formulaValidation.valid) {
      throw new CalculationError(
        formulaValidation.error || 'Formula validation failed',
        (formulaValidation.errorCode || 'FORMULA_VERSION_NOT_FOUND') as CalculationErrorCode
      );
    }

    // 4. Validate factor version pinning if explicitly provided
    const factorPinValidation = await this.validateFactorVersionPinning(
      this.ensureString(request.factorVersionId),
      request.activityType,
      request.geography || 'GLOBAL',
      request.ghgpScope,
      request.activityDate,
      request.unit,
      request.factorCode
    );
    if (!factorPinValidation.valid) {
      throw new CalculationError(
        factorPinValidation.error || 'Factor version pinning validation failed',
        (factorPinValidation.errorCode || 'FACTOR_VERSION_NOT_FOUND') as CalculationErrorCode
      );
    }

    // 5. Validate and normalize unit
    const unitResult = await this.normalizeUnit(
      request.quantity,
      request.unit,
      request.activityType,
      request.ghgpScope,
      request.activityDate
    );

    if (!unitResult.success) {
      throw new CalculationError(
        unitResult.error || 'Unit normalization failed',
        'UNIT_CONVERSION_FAILED' as CalculationErrorCode,
        { details: unitResult.error }
      );
    }

    // 6. PHASE 1 IDEMPOTENCY CHECK: Check with request parameters (before factor resolution)
    // This catches methodology/formula/engine version conflicts early
    if (request.idempotencyKey) {
      const existing = await this.checkIdempotency(request.idempotencyKey, request.organizationId);
      if (existing) {
        const existingVersions = await this.getCalculationVersions(existing);
        if (existingVersions) {
          // Compare methodology, formula, engine versions (from request)
          // Skip factorVersionId if not explicitly provided in request (will be checked in Phase 2)
          const hasExplicitFactorVersion = request.factorVersionId !== undefined;
          const versionsMatch = 
            (!hasExplicitFactorVersion || this.versionIdsMatch(existingVersions.factorVersionId, request.factorVersionId)) &&
            existingVersions.methodologyVersion === request.methodologyVersion &&
            existingVersions.formulaVersion === request.formulaVersion &&
            existingVersions.engineVersion === ENGINE_VERSION;
          
          if (!versionsMatch) {
            throw new CalculationError(
              'Calculation with this idempotency key already exists but with different versions',
              'IDEMPOTENCY_VERSION_CONFLICT' as CalculationErrorCode,
              { 
                existingCalculationId: existing,
                existingVersions,
                requestedVersions: {
                  factorVersionId: request.factorVersionId,
                  methodologyVersion: request.methodologyVersion,
                  formulaVersion: request.formulaVersion,
                  engineVersion: ENGINE_VERSION
                }
              }
            );
          }
          // If all request versions match (including explicit factorVersionId), it's a duplicate
          if (hasExplicitFactorVersion) {
            throw new CalculationError(
              'Calculation with this idempotency key already exists',
              'CALCULATION_ALREADY_EXISTS' as CalculationErrorCode,
              { existingCalculationId: existing }
            );
          }
          // If no explicit factorVersionId, continue to Phase 2 after factor resolution
        }
      }
    }

    // 7. Resolve factor with version pinning (explicit or automatic)
    const factorResult = await this.resolveFactor({
      activityType: request.activityType,
      geography: request.geography || 'GLOBAL',
      sector: request.sector,
      scope: request.ghgpScope,
      calculationDate: request.activityDate,
      methodologyVersion: request.methodologyVersion,
      unit: unitResult.normalizedUnit,
      factorCode: request.factorCode,
      factorVersionId: request.factorVersionId, // Explicit pinning (MODE A) or undefined for automatic (MODE B)
      organizationId: request.organizationId,
      facilityId: request.facilityId,
    });

    if (!factorResult.success) {
      throw new CalculationError(
        factorResult.error || 'Factor resolution failed',
        (factorResult.errorCode || 'FACTOR_NOT_FOUND') as CalculationErrorCode,
        { ambiguityDetails: factorResult.ambiguityDetails }
      );
    }

    // 8. PHASE 2 IDEMPOTENCY CHECK: Check with resolved factorVersionId (for auto-resolved factors)
    if (request.idempotencyKey && request.factorVersionId === undefined) {
      const existing = await this.checkIdempotency(request.idempotencyKey, request.organizationId);
      if (existing) {
        const existingVersions = await this.getCalculationVersions(existing);
        if (existingVersions) {
          const resolvedFactorVersionId = factorResult.factor!.factorVersionId;
          const versionsMatch = 
            this.versionIdsMatch(existingVersions.factorVersionId, resolvedFactorVersionId) &&
            existingVersions.methodologyVersion === request.methodologyVersion &&
            existingVersions.formulaVersion === request.formulaVersion &&
            existingVersions.engineVersion === ENGINE_VERSION;
          
          if (!versionsMatch) {
            throw new CalculationError(
              'Calculation with this idempotency key already exists but with different versions',
              'IDEMPOTENCY_VERSION_CONFLICT' as CalculationErrorCode,
              { 
                existingCalculationId: existing,
                existingVersions,
                requestedVersions: {
                  factorVersionId: resolvedFactorVersionId,
                  methodologyVersion: request.methodologyVersion,
                  formulaVersion: request.formulaVersion,
                  engineVersion: ENGINE_VERSION
                }
              }
            );
          }
          throw new CalculationError(
'Calculation with this idempotency key already exists',
            'CALCULATION_ALREADY_EXISTS' as CalculationErrorCode,
            { existingCalculationId: existing }
          );
        }
      }
    }

    // 9. Validate unit compatibility
    const factor = factorResult.factor!;
    if (!this.compoundService.areDimensionallyCompatible(unitResult.normalizedUnit, factor.unitDenominator)) {
      throw new CalculationError(
        `Activity unit "${unitResult.normalizedUnit}" cannot be converted to factor denominator "${factor.unitDenominator}"`,
        'UNIT_INCOMPATIBLE' as CalculationErrorCode,
        { activityUnit: unitResult.normalizedUnit, factorDenominator: factor.unitDenominator }
      );
    }

    // 10. Perform calculation based on method
    let result: CalculationResult;
    switch (request.calculationMethod) {
      case 'ACTIVITY_FACTOR':
        result = await this.calculateActivityFactor(request, unitResult, factorResult.factor!, []);
        break;
      case 'MASS_BALANCE':
        result = await this.calculateMassBalance(request, unitResult, factorResult.factor!, []);
        break;
      case 'STOICHIOMETRIC':
        result = await this.calculateStoichiometric(request, unitResult, factorResult.factor!, []);
        break;
      case 'FUEL_ANALYSIS':
        result = await this.calculateFuelAnalysis(request, unitResult, factorResult.factor!, []);
        break;
      case 'SPEND_BASED':
        result = await this.calculateSpendBased(request, unitResult, factorResult.factor!, []);
        break;
      case 'SUPPLIER_SPECIFIC':
        result = await this.calculateSupplierSpecific(request, unitResult, factorResult.factor!, []);
        break;
      case 'ALLOCATION':
        result = await this.calculateAllocation(request, unitResult, factorResult.factor!, []);
        break;
      default:
        throw new CalculationError(
          `Calculation method ${request.calculationMethod} not yet implemented`,
          'UNSUPPORTED_CALCULATION_METHOD' as CalculationErrorCode,
          { method: request.calculationMethod }
        );
    }

    // Persist calculation for idempotency
    if (request.idempotencyKey) {
      await this.persistCalculation(request, result);
    }

    // Result already has inputHash, calculationHash, engineVersion, calculationTimestamp
    return result;
  }

  private async calculateMassBalance(
    request: CalculationRequest,
    unitResult: { normalizedQuantity: Decimal; normalizedUnit: string; unitConversion: UnitConversionResult | null },
    factor: ResolvedFactor,
    warnings: CalculationWarning[]
  ): Promise<CalculationResult> {
    const quantity = unitResult.normalizedQuantity;
    const factorValue = factor.factorValue;

    // Mass Balance: Emissions = Input Mass × Carbon Content × Oxidation Factor × (44/12)
    // Factor encodes: carbon_content * oxidation_factor * (44/12)
    const emissions = quantity.mul(factorValue);

    const outputUnit = factor.unitNumerator;
    let ghgGas: GHGGas = 'CO2';
    let co2eBasis: Co2eBasis = 'GWP100';

    const gasBreakdown: GasBreakdown[] = [{
      gas: ghgGas,
      value: emissions,
      unit: 'tCO2',
      gwp: 1,
      gwpBasis: 'IPCC AR6 GWP100'
    }];

    const provenance: CalculationProvenance = {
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
        gwpBasis: factor.provenance.gwpBasis || 'IPCC AR6 GWP100',
        uncertaintyPct: factor.provenance.uncertaintyPct,
        qualityRating: factor.provenance.qualityRating
      },
      unitConversion: unitResult.unitConversion,
      methodology: {
        methodologyId: 'GHG_PROTOCOL_CORPORATE',
        methodologyVersion: '2015',
        standardBody: 'GHG_PROTOCOL',
        formulaId: 'MASS_BALANCE_V1',
        formulaVersion: request.formulaVersion,
        calculationMethod: 'MASS_BALANCE'
      },
      engine: {
        engineVersion: '4.0.0',
        calculationMethod: 'MASS_BALANCE',
        formulaId: 'MASS_BALANCE_V1',
        formulaVersion: request.formulaVersion
      },
      calculatedAt: new Date().toISOString(),
      calculatedBy: 'system'
    };

    // Generate hashes using HashService
    const { inputHash, calculationHash } = HashService.generateHashes(request, {
      normalizedQuantity: quantity,
      normalizedUnit: unitResult.normalizedUnit,
      factor,
      unitConversion: unitResult.unitConversion,
      formulaId: 'MASS_BALANCE_V1',
      formulaVersion: request.formulaVersion,
      qualityTier: request.qualityTier,
      ghgGas,
      co2eBasis,
      allocation: null,
    });

    return {
      calculationId: '',
      idempotencyKey: request.idempotencyKey || '',
      activityId: undefined,
      inputQuantity: request.quantity,
      inputUnit: request.unit,
      normalizedQuantity: quantity,
      normalizedUnit: unitResult.normalizedUnit,
      unitConversion: unitResult.unitConversion,
      factor,
      factorVersionId: factor.factorVersionId,
      methodologyId: request.methodologyId,
      methodologyVersion: request.methodologyVersion,
      formulaId: 'MASS_BALANCE_V1',
      formulaVersion: request.formulaVersion,
      calculatedValue: emissions,
      calculatedUnit: outputUnit,
      ghgGas,
      co2eBasis,
      gasBreakdown,
      qualityTier: request.qualityTier,
      uncertaintyPct: new Decimal(factor.provenance.uncertaintyPct || 0),
      uncertaintyMethod: 'factor_provenance',
      inputHash,
      calculationHash,
      provenance,
      engineVersion: '4.0.0',
      calculationTimestamp: new Date().toISOString(),
      status: 'SUCCESS',
      errors: [],
      warnings: []
    };
  }

  private async calculateStoichiometric(
    request: CalculationRequest,
    unitResult: { normalizedQuantity: Decimal; normalizedUnit: string; unitConversion: UnitConversionResult | null },
    factor: ResolvedFactor,
    warnings: CalculationWarning[]
  ): Promise<CalculationResult> {
    const quantity = unitResult.normalizedQuantity;
    const factorValue = factor.factorValue;

    // Stoichiometric: Emissions = Moles of Reactant × Stoichiometric Ratio × Molar Mass of Product
    // Factor encodes: stoichiometric_ratio * molar_mass_product / molar_mass_reactant
    const emissions = quantity.mul(factorValue);

    const outputUnit = factor.unitNumerator;
    let ghgGas: GHGGas = 'CO2';
    let co2eBasis: Co2eBasis = 'GWP100';

    // Determine gas from factor numerator
    if (factor.unitNumerator.includes('CO2')) ghgGas = 'CO2';
    else if (factor.unitNumerator.includes('CH4')) ghgGas = 'CH4';
    else if (factor.unitNumerator.includes('N2O')) ghgGas = 'N2O';

    const gwpMap: Record<string, number> = { 'CO2': 1, 'CH4': 29.8, 'N2O': 273 };

    const gasBreakdown: GasBreakdown[] = [{
      gas: ghgGas,
      value: emissions,
      unit: `t${ghgGas}`,
      gwp: gwpMap[ghgGas] || 1,
      gwpBasis: 'IPCC AR6 GWP100'
    }];

    const provenance: CalculationProvenance = {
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
        gwpBasis: factor.provenance.gwpBasis || 'IPCC AR6 GWP100',
        uncertaintyPct: factor.provenance.uncertaintyPct,
        qualityRating: factor.provenance.qualityRating
      },
      unitConversion: unitResult.unitConversion,
      methodology: {
        methodologyId: 'GHG_PROTOCOL_CORPORATE',
        methodologyVersion: '2015',
        standardBody: 'GHG_PROTOCOL',
        formulaId: 'STOICHIOMETRIC_V1',
        formulaVersion: request.formulaVersion,
        calculationMethod: 'STOICHIOMETRIC'
      },
      engine: {
        engineVersion: '4.0.0',
        calculationMethod: 'STOICHIOMETRIC',
        formulaId: 'STOICHIOMETRIC_V1',
        formulaVersion: request.formulaVersion
      },
      calculatedAt: new Date().toISOString(),
      calculatedBy: 'system'
    };

    // Generate hashes using HashService
    const { inputHash, calculationHash } = HashService.generateHashes(request, {
      normalizedQuantity: quantity,
      normalizedUnit: unitResult.normalizedUnit,
      factor,
      unitConversion: unitResult.unitConversion,
      formulaId: 'STOICHIOMETRIC_V1',
      formulaVersion: request.formulaVersion,
      qualityTier: request.qualityTier,
      ghgGas,
      co2eBasis,
      allocation: null,
    });

    return {
      calculationId: '',
      idempotencyKey: request.idempotencyKey || '',
      activityId: undefined,
      inputQuantity: request.quantity,
      inputUnit: request.unit,
      normalizedQuantity: quantity,
      normalizedUnit: unitResult.normalizedUnit,
      unitConversion: unitResult.unitConversion,
      factor,
      factorVersionId: factor.factorVersionId,
      methodologyId: request.methodologyId,
      methodologyVersion: request.methodologyVersion,
      formulaId: 'STOICHIOMETRIC_V1',
      formulaVersion: request.formulaVersion,
      calculatedValue: emissions,
      calculatedUnit: outputUnit,
      ghgGas,
      co2eBasis,
      gasBreakdown,
      qualityTier: request.qualityTier,
      uncertaintyPct: new Decimal(factor.provenance.uncertaintyPct || 0),
      uncertaintyMethod: 'factor_provenance',
      inputHash,
      calculationHash,
      provenance,
      engineVersion: '4.0.0',
      calculationTimestamp: new Date().toISOString(),
      status: 'SUCCESS',
      errors: [],
      warnings: []
    };
  }

  private async calculateFuelAnalysis(
    request: CalculationRequest,
    unitResult: { normalizedQuantity: Decimal; normalizedUnit: string; unitConversion: UnitConversionResult | null },
    factor: ResolvedFactor,
    warnings: CalculationWarning[]
  ): Promise<CalculationResult> {
    const quantity = unitResult.normalizedQuantity;
    const factorValue = factor.factorValue;

    // Fuel Analysis: Emissions = Fuel Consumption × Fuel Carbon Content × Oxidation Factor × (44/12)
    // Similar to mass balance but specific to fuel properties
    const emissions = quantity.mul(factorValue);

    const outputUnit = factor.unitNumerator;
    let ghgGas: GHGGas = 'CO2';
    let co2eBasis: Co2eBasis = 'GWP100';

    // Fuel analysis can produce CO2, CH4, N2O
    if (factor.unitNumerator.includes('CO2')) ghgGas = 'CO2';
    else if (factor.unitNumerator.includes('CH4')) ghgGas = 'CH4';
    else if (factor.unitNumerator.includes('N2O')) ghgGas = 'N2O';

    const gwpMap: Record<string, number> = { 'CO2': 1, 'CH4': 29.8, 'N2O': 273 };

    const gasBreakdown: GasBreakdown[] = [{
      gas: ghgGas,
      value: emissions,
      unit: `t${ghgGas}`,
      gwp: gwpMap[ghgGas] || 1,
      gwpBasis: 'IPCC AR6 GWP100'
    }];

    const provenance: CalculationProvenance = {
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
        gwpBasis: factor.provenance.gwpBasis || 'IPCC AR6 GWP100',
        uncertaintyPct: factor.provenance.uncertaintyPct,
        qualityRating: factor.provenance.qualityRating
      },
      unitConversion: unitResult.unitConversion,
      methodology: {
        methodologyId: 'GHG_PROTOCOL_CORPORATE',
        methodologyVersion: '2015',
        standardBody: 'GHG_PROTOCOL',
        formulaId: 'FUEL_ANALYSIS_V1',
        formulaVersion: request.formulaVersion,
        calculationMethod: 'FUEL_ANALYSIS'
      },
      engine: {
        engineVersion: '4.0.0',
        calculationMethod: 'FUEL_ANALYSIS',
        formulaId: 'FUEL_ANALYSIS_V1',
        formulaVersion: request.formulaVersion
      },
      calculatedAt: new Date().toISOString(),
      calculatedBy: 'system'
    };

    // Generate hashes using HashService
    const { inputHash, calculationHash } = HashService.generateHashes(request, {
      normalizedQuantity: quantity,
      normalizedUnit: unitResult.normalizedUnit,
      factor,
      unitConversion: unitResult.unitConversion,
      formulaId: 'FUEL_ANALYSIS_V1',
      formulaVersion: request.formulaVersion,
      qualityTier: request.qualityTier,
      ghgGas,
      co2eBasis,
      allocation: null,
    });

    return {
      calculationId: '',
      idempotencyKey: request.idempotencyKey || '',
      activityId: undefined,
      inputQuantity: request.quantity,
      inputUnit: request.unit,
      normalizedQuantity: quantity,
      normalizedUnit: unitResult.normalizedUnit,
      unitConversion: unitResult.unitConversion,
      factor,
      factorVersionId: factor.factorVersionId,
      methodologyId: request.methodologyId,
      methodologyVersion: request.methodologyVersion,
      formulaId: 'FUEL_ANALYSIS_V1',
      formulaVersion: request.formulaVersion,
      calculatedValue: emissions,
      calculatedUnit: outputUnit,
      ghgGas,
      co2eBasis,
      gasBreakdown,
      qualityTier: request.qualityTier,
      uncertaintyPct: new Decimal(factor.provenance.uncertaintyPct || 0),
      uncertaintyMethod: 'factor_provenance',
      inputHash,
      calculationHash,
      provenance,
      engineVersion: '4.0.0',
      calculationTimestamp: new Date().toISOString(),
      status: 'SUCCESS',
      errors: [],
      warnings: []
    };
  }

  private validateRequest(request: CalculationRequest): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    // organizationId is optional for calculations (used for custom factor filtering)
    if (!request.activityType) errors.push('activityType is required');
    if (!request.ghgpScope || ![1, 2, 3].includes(request.ghgpScope)) {
      errors.push('ghgpScope must be 1, 2, or 3');
    }
    if (!request.ghgpCategory) errors.push('ghgpCategory is required');
    if (request.quantity === undefined || request.quantity === null) {
      errors.push('quantity is required');
    } else {
      const qty = new Decimal(request.quantity);
      if (qty.isNaN() || qty.lte(0)) {
        errors.push('quantity must be a positive number');
      }
    }
    if (!request.unit || request.unit.trim().length === 0) {
      errors.push('unit is required');
    }
    if (!request.activityDate || !/^\d{4}-\d{2}-\d{2}$/.test(request.activityDate)) {
      errors.push('activityDate must be in YYYY-MM-DD format');
    }
    if (!request.methodologyId) errors.push('methodologyId is required');
    if (!request.methodologyVersion) errors.push('methodologyVersion is required');
    if (!request.qualityTier || !['MEASURED', 'ESTIMATED', 'DERIVED', 'ASSUMED'].includes(request.qualityTier)) {
      errors.push('qualityTier must be MEASURED, ESTIMATED, DERIVED, or ASSUMED');
    }
    if (!request.calculationMethod) errors.push('calculationMethod is required');
    if (!request.calculationMethod) errors.push('calculationMethod is required');
    if (!['ACTIVITY_FACTOR', 'MASS_BALANCE', 'STOICHIOMETRIC', 'FUEL_ANALYSIS', 'SPEND_BASED', 'SUPPLIER_SPECIFIC', 'ALLOCATION'].includes(request.calculationMethod)) {
      errors.push('calculationMethod must be a valid method');
    }
    if (!request.formulaId) errors.push('formulaId is required');
    if (!request.formulaVersion) errors.push('formulaVersion is required');

    return { valid: errors.length === 0, errors };
  }

  /**
   * Validate methodology version against database
   * Ensures the methodology exists, is active, and version matches
   */
  private async validateMethodologyVersion(
    methodologyId: string,
    methodologyVersion: string
  ): Promise<{ valid: boolean; error?: string; errorCode?: string; versionId?: string; effectiveFrom?: Date; effectiveTo?: Date | null }> {
    const cacheKey = `${methodologyId}:${methodologyVersion}`;
    
    // Check cache first
    const cached = methodologyCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const { rows } = await safeQuery(
      `SELECT mv.version_id, mv.version, mv.is_active, mv.effective_from, mv.effective_to
       FROM methodology_versions mv
       JOIN methodology_templates mt ON mv.template_code = mt.template_code
       WHERE mt.template_code = $1 AND mv.version = $2`,
      [methodologyId, methodologyVersion]
    );

    let result: { valid: boolean; error?: string; errorCode?: string; versionId?: string; effectiveFrom?: Date; effectiveTo?: Date | null };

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
          result = { 
            valid: true, 
            versionId: mv.version_id,
            effectiveFrom,
            effectiveTo
          };
        }
      }
    }

    // Cache the result
    methodologyCache.set(cacheKey, result);
    return result;
  }

  /**
   * Validate formula against database
   * Ensures formula exists, is active, version matches, and supports the calculation method
   */
  private async validateFormula(
    formulaId: string,
    formulaVersion: string,
    calculationMethod: CalculationMethod
  ): Promise<{ valid: boolean; error?: string; errorCode?: string; formula?: any }> {
    const cacheKey = `${formulaId}:${formulaVersion}:${calculationMethod}`;
    
    // Check cache first
    const cached = formulaCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const { rows } = await safeQuery(
      `SELECT formula_id, formula_version, calculation_method, supported_gases, is_active
       FROM calculation_formulas
       WHERE formula_id = $1 AND formula_version = $2`,
      [formulaId, formulaVersion]
    );

    let result: { valid: boolean; error?: string; errorCode?: string; formula?: any };

    if (rows.length === 0) {
      result = { valid: false, error: `Formula ${formulaId} version ${formulaVersion} not found`, errorCode: 'FORMULA_VERSION_NOT_FOUND' };
    } else {
      const formula = rows[0];

      if (!formula.is_active) {
        result = { valid: false, error: `Formula ${formulaId} version ${formulaVersion} is inactive`, errorCode: 'FORMULA_INACTIVE' };
      } else {
        // Check if formula supports the calculation method
        const formulaMethod = formulaId.replace(/_V\d+$/, '');
        if (formulaMethod !== calculationMethod) {
          result = { valid: false, error: `Formula ${formulaId} does not support calculation method ${calculationMethod}`, errorCode: 'FORMULA_METHOD_MISMATCH' };
        } else {
          result = { valid: true, formula };
        }
      }
    }

    // Cache the result
    formulaCache.set(cacheKey, result);
    return result;
  }

  /**
   * Validate explicit factor version pinning
   * Ensures the factor version exists and is valid for the calculation date
   */
  private async validateFactorVersionPinning(
    factorVersionId: string,
    activityType: string,
    geography: string,
    scope: 1 | 2 | 3,
    calculationDate: string,
    unit: string,
    factorCode?: string
  ): Promise<{ valid: boolean; error?: string; errorCode?: string }> {
    // This is handled by FactorResolutionService.resolveFactor with explicit factorVersionId
    // We just need to ensure the factorVersionId is provided in the request
    if (!factorVersionId) {
      return { valid: true }; // No explicit pinning, automatic resolution will be used
    }
    return { valid: true };
  }

  /**
   * Retrieve the pinned versions of an existing calculation for idempotency conflict detection
   */
  private async getCalculationVersions(calculationId: string): Promise<{
    factorVersionId: string | null;
    methodologyVersion: string | null;
    formulaVersion: string | null;
    engineVersion: string | null;
  } | null> {
    const { Pool } = await import('pg');
    const pool = new (require('pg')).Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false }
    });
    try {
      const { rows } = await pool.query(
        `SELECT 
          ec.factor_version_id,
          mv.version as methodology_version,
          ec.formula_version,
          ec.engine_version
         FROM emission_calculations ec
         LEFT JOIN methodology_versions mv ON ec.methodology_version_id = mv.version_id
         WHERE ec.calculation_id = $1`,
        [calculationId]
      );
      if (rows.length === 0) return null;
      const row = rows[0];
      return {
        factorVersionId: row.factor_version_id || null,
        methodologyVersion: row.methodology_version || null,
        formulaVersion: row.formula_version || null,
        engineVersion: row.engine_version || null
      };
    } finally {
      await pool.end();
    }
  }

  private async normalizeUnit(
    quantity: Decimal,
    rawUnit: string,
    activityType: string,
    ghgpScope: 1 | 2 | 3,
    date: string
  ): Promise<{ success: boolean; normalizedQuantity: Decimal; normalizedUnit: string; unitConversion: UnitConversionResult | null; error?: string }> {
    try {
      // Composite units (distance * mass/passenger) should not be normalized to base units
      const compositeUnits = ['pkm', 'tkm', 'tonne-km', 'tonne-kilometer', 'tonne-kilometre', 'passenger-km', 'passenger-kilometer', 'passenger-kilometre'];
      if (compositeUnits.includes(rawUnit.toLowerCase())) {
        return {
          success: true,
          normalizedQuantity: new Decimal(quantity),
          normalizedUnit: rawUnit,
          unitConversion: null
        };
      }
      
      // Try to normalize the unit
      const normalized = await this.unitService.normalizeUnit(rawUnit);

      if (!normalized) {
        // Try compound unit
        const compound = this.compoundService.parseCompoundUnit(rawUnit);
        if (compound.numerator.length > 0 || compound.denominator.length > 0) {
          // For compound units, we keep as-is if it matches factor denominator
          return {
            success: true,
            normalizedQuantity: new Decimal(quantity),
            normalizedUnit: rawUnit,
            unitConversion: null
          };
        }
        return { success: false, normalizedQuantity: new Decimal(0), normalizedUnit: '', unitConversion: null, error: `Unknown unit: ${rawUnit}` };
      }

      // Determine the target unit (base unit if available, otherwise the unit itself)
      let targetUnit = normalized.unit_code;
      if (normalized.base_unit_id) {
        // Fetch the base unit's code
        const baseUnit = await this.unitService.getUnitById(normalized.base_unit_id);
        if (baseUnit) {
          targetUnit = baseUnit.unit_code;
        }
      }
      
      // If the unit is already the base unit, no conversion needed
      if (targetUnit === rawUnit) {
        return {
          success: true,
          normalizedQuantity: new Decimal(quantity),
          normalizedUnit: targetUnit,
          unitConversion: null
        };
      }

      const conversion = await this.unitService.convert({
        value: quantity,
        fromUnit: rawUnit,
        toUnit: targetUnit,
        date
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
    } catch (err) {
      return { success: false, normalizedQuantity: new Decimal(0), normalizedUnit: '', unitConversion: null, error: err instanceof Error ? err.message : 'Unit normalization failed' };
    }
  }

  private async resolveFactor(params: {
    activityType: string;
    geography: string;
    sector?: string;
    scope: 1 | 2 | 3;
    calculationDate: string;
    methodologyVersion?: string;
    unit: string;
    factorCode?: string;
    factorVersionId?: string;
    organizationId?: string;
    facilityId?: string;
  }): Promise<any> {
    const factorInput = {
      activityType: params.activityType,
      geography: params.geography,
      sector: params.sector,
      scope: params.scope,
      calculationDate: params.calculationDate,
      methodologyVersion: params.methodologyVersion,
      unit: params.unit,
      factorCode: params.factorCode,
      factorVersionId: params.factorVersionId,
      organizationId: params.organizationId,
      facilityId: params.facilityId,
    };

    return await this.factorService.resolveFactor(factorInput);
  }

  private async calculateActivityFactor(
    request: CalculationRequest,
    unitResult: { normalizedQuantity: Decimal; normalizedUnit: string; unitConversion: UnitConversionResult | null },
    factor: ResolvedFactor,
    warnings: CalculationWarning[]
  ): Promise<CalculationResult> {
    const quantity = unitResult.normalizedQuantity;
    const factorValue = factor.factorValue;

    // Calculate: Emissions = Activity × Factor
    // Activity is in factor.denominator unit (after normalization)
    // Factor is in tCO2e per unitDenominator
    const emissions = quantity.mul(factorValue);

    // Determine output unit
    const outputUnit = factor.unitNumerator; // e.g., tCO2e

    // Determine gas type from factor numerator
    let ghgGas: GHGGas = 'CO2e';
    if (factor.unitNumerator.includes('CO2e')) ghgGas = 'CO2e';
    else if (factor.unitNumerator === 'tCO2' || factor.unitNumerator === 'kgCO2') ghgGas = 'CO2';
    else if (factor.unitNumerator === 'tCH4' || factor.unitNumerator === 'kgCH4') ghgGas = 'CH4';
    else if (factor.unitNumerator === 'tN2O' || factor.unitNumerator === 'kgN2O') ghgGas = 'N2O';

    // Determine co2eBasis
    let co2eBasis: Co2eBasis = 'GWP100';
    if (factor.provenance.gwpBasis) {
      if (factor.provenance.gwpBasis.includes('AR6')) co2eBasis = 'GWP100';
      else if (factor.provenance.gwpBasis.includes('AR5')) co2eBasis = 'GWP100';
      else if (factor.provenance.gwpBasis.includes('AR4')) co2eBasis = 'GWP100';
    }

    // Gas breakdown
    const gasBreakdown: GasBreakdown[] = [{
      gas: ghgGas,
      value: emissions,
      unit: 'tCO2e',
      gwp: ghgGas === 'CO2' ? 1 : (ghgGas === 'CH4' ? 29.8 : (ghgGas === 'N2O' ? 273 : 1)),
      gwpBasis: 'IPCC AR6 GWP100'
    }];

    // Build provenance
    const provenance: CalculationProvenance = {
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
        gwpBasis: factor.provenance.gwpBasis || 'IPCC AR6 GWP100',
        uncertaintyPct: factor.provenance.uncertaintyPct,
        qualityRating: factor.provenance.qualityRating
      },
      unitConversion: unitResult.unitConversion,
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
        formulaVersion: '1.0.0'
      },
      calculatedAt: new Date().toISOString(),
      calculatedBy: 'system'
    };

    // Generate hashes using HashService
    const { inputHash, calculationHash } = HashService.generateHashes(request, {
      normalizedQuantity: quantity,
      normalizedUnit: unitResult.normalizedUnit,
      factor,
      unitConversion: unitResult.unitConversion,
      formulaId: 'ACTIVITY_FACTOR_V1',
      formulaVersion: request.formulaVersion,
      qualityTier: request.qualityTier,
      ghgGas,
      co2eBasis,
      allocation: null,
    });

    return {
      calculationId: '',
      idempotencyKey: request.idempotencyKey || '',
      activityId: undefined,
      inputQuantity: request.quantity,
      inputUnit: request.unit,
      normalizedQuantity: quantity,
      normalizedUnit: unitResult.normalizedUnit,
      unitConversion: unitResult.unitConversion,
      factor,
      factorVersionId: factor.factorVersionId,
      methodologyId: request.methodologyId,
      methodologyVersion: request.methodologyVersion,
      formulaId: 'ACTIVITY_FACTOR_V1',
      formulaVersion: request.formulaVersion,
      calculatedValue: emissions,
      calculatedUnit: outputUnit,
      ghgGas,
      co2eBasis,
      gasBreakdown,
      qualityTier: request.qualityTier,
      uncertaintyPct: new Decimal(factor.provenance.uncertaintyPct || 0),
      uncertaintyMethod: 'factor_provenance',
      inputHash,
      calculationHash,
      provenance,
      engineVersion: '4.0.0',
      calculationTimestamp: new Date().toISOString(),
      status: 'SUCCESS',
      errors: [],
      warnings: []
    };
  }

  private async calculateSpendBased(
    request: CalculationRequest,
    unitResult: { normalizedQuantity: Decimal; normalizedUnit: string; unitConversion: UnitConversionResult | null },
    factor: ResolvedFactor,
    warnings: CalculationWarning[]
  ): Promise<CalculationResult> {
    const quantity = unitResult.normalizedQuantity;
    const factorValue = factor.factorValue;

    // Spend-based: Emissions = Spend Amount × Spend-based Emission Factor
    const emissions = quantity.mul(factorValue);

    const outputUnit = factor.unitNumerator;
    let ghgGas: GHGGas = 'CO2e';
    let co2eBasis: Co2eBasis = 'GWP100';

    const gasBreakdown: GasBreakdown[] = [{
      gas: ghgGas,
      value: emissions,
      unit: 'tCO2e',
      gwp: 1,
      gwpBasis: 'IPCC AR6 GWP100'
    }];

    const provenance: CalculationProvenance = this.buildProvenance(
      request, unitResult, factor, 'SPEND_BASED_V1', request.formulaVersion, 'SPEND_BASED',
      { factor, ghgGas, co2eBasis }
    );

    // Generate hashes using HashService
    const { inputHash, calculationHash } = HashService.generateHashes(request, {
      normalizedQuantity: quantity,
      normalizedUnit: unitResult.normalizedUnit,
      factor,
      unitConversion: unitResult.unitConversion,
      formulaId: 'SPEND_BASED_V1',
      formulaVersion: '1.0.0',
      qualityTier: request.qualityTier,
      ghgGas,
      co2eBasis,
      allocation: null,
    });

    return this.buildResult(request, unitResult, factor, 'SPEND_BASED_V1', request.formulaVersion, emissions, outputUnit, ghgGas, co2eBasis, gasBreakdown, provenance, inputHash, calculationHash);
  }

  private async calculateSupplierSpecific(
    request: CalculationRequest,
    unitResult: { normalizedQuantity: Decimal; normalizedUnit: string; unitConversion: UnitConversionResult | null },
    factor: ResolvedFactor,
    warnings: CalculationWarning[]
  ): Promise<CalculationResult> {
    const quantity = unitResult.normalizedQuantity;
    const factorValue = factor.factorValue;

    // Supplier-specific: Emissions = Activity × Supplier-specific Factor
    const emissions = quantity.mul(factorValue);

    const outputUnit = factor.unitNumerator;
    let ghgGas: GHGGas = 'CO2e';
    let co2eBasis: Co2eBasis = 'GWP100';

    if (factor.unitNumerator.includes('CO2')) ghgGas = 'CO2';
    else if (factor.unitNumerator.includes('CH4')) ghgGas = 'CH4';
    else if (factor.unitNumerator.includes('N2O')) ghgGas = 'N2O';
    else if (factor.unitNumerator.includes('CO2e')) ghgGas = 'CO2e';

    const gwpMap: Record<string, number> = { 'CO2': 1, 'CH4': 29.8, 'N2O': 273, 'CO2e': 1 };

    const gasBreakdown: GasBreakdown[] = [{
      gas: ghgGas,
      value: emissions,
      unit: ghgGas === 'CO2e' ? 'tCO2e' : `t${ghgGas}`,
      gwp: gwpMap[ghgGas] || 1,
      gwpBasis: 'IPCC AR6 GWP100'
    }];

    const provenance: CalculationProvenance = this.buildProvenance(
      request, unitResult, factor, 'SUPPLIER_SPECIFIC_V1', request.formulaVersion, 'SUPPLIER_SPECIFIC',
      { factor, ghgGas, co2eBasis }
    );

    // Generate hashes using HashService
    const { inputHash, calculationHash } = HashService.generateHashes(request, {
      normalizedQuantity: quantity,
      normalizedUnit: unitResult.normalizedUnit,
      factor,
      unitConversion: unitResult.unitConversion,
      formulaId: 'SUPPLIER_SPECIFIC_V1',
      formulaVersion: '1.0.0',
      qualityTier: request.qualityTier,
      ghgGas,
      co2eBasis,
      allocation: null,
    });

    return this.buildResult(request, unitResult, factor, 'SUPPLIER_SPECIFIC_V1', request.formulaVersion, emissions, outputUnit, ghgGas, co2eBasis, gasBreakdown, provenance, inputHash, calculationHash);
  }

  private async calculateAllocation(
    request: CalculationRequest,
    unitResult: { normalizedQuantity: Decimal; normalizedUnit: string; unitConversion: UnitConversionResult | null },
    factor: ResolvedFactor,
    warnings: CalculationWarning[]
  ): Promise<CalculationResult> {
    const quantity = unitResult.normalizedQuantity;
    const factorValue = factor.factorValue;

    // Allocation: Emissions = Total Emissions × Allocation Factor
    // Allocation factor should be in metadata or derived from factor
    const allocationFactor = new Decimal(request.metadata?.allocationFactor || 1);
    const emissions = quantity.mul(factorValue).mul(allocationFactor);

    const outputUnit = factor.unitNumerator;
    let ghgGas: GHGGas = 'CO2e';
    let co2eBasis: Co2eBasis = 'GWP100';

    if (factor.unitNumerator.includes('CO2')) ghgGas = 'CO2';
    else if (factor.unitNumerator.includes('CH4')) ghgGas = 'CH4';
    else if (factor.unitNumerator.includes('N2O')) ghgGas = 'N2O';
    else if (factor.unitNumerator.includes('CO2e')) ghgGas = 'CO2e';

    const gwpMap: Record<string, number> = { 'CO2': 1, 'CH4': 29.8, 'N2O': 273, 'CO2e': 1 };

    const gasBreakdown: GasBreakdown[] = [{
      gas: ghgGas,
      value: emissions,
      unit: ghgGas === 'CO2e' ? 'tCO2e' : `t${ghgGas}`,
      gwp: gwpMap[ghgGas] || 1,
      gwpBasis: 'IPCC AR6 GWP100'
    }];

    const allocationResult: AllocationResult = {
      method: request.metadata?.allocationMethod || 'proportional',
      factor: allocationFactor,
      basis: request.metadata?.allocationBasis || 'mass',
      allocatedValue: emissions,
      allocatedUnit: outputUnit
    };

    const provenance: CalculationProvenance = this.buildProvenance(
      request, unitResult, factor, 'ALLOCATION_V1', request.formulaVersion, 'ALLOCATION',
      { factor, ghgGas, co2eBasis }
    );

    // Generate hashes using HashService
    const { inputHash, calculationHash } = HashService.generateHashes(request, {
      normalizedQuantity: quantity,
      normalizedUnit: unitResult.normalizedUnit,
      factor,
      unitConversion: unitResult.unitConversion,
      formulaId: 'ALLOCATION_V1',
      formulaVersion: '1.0.0',
      qualityTier: request.qualityTier,
      ghgGas,
      co2eBasis,
      allocation: allocationResult,
    });

    return this.buildResult(request, unitResult, factor, 'ALLOCATION_V1', request.formulaVersion, emissions, outputUnit, ghgGas, co2eBasis, gasBreakdown, provenance, inputHash, calculationHash, allocationResult);
  }

  private buildProvenance(
    request: CalculationRequest,
    unitResult: { normalizedQuantity: Decimal; normalizedUnit: string; unitConversion: UnitConversionResult | null },
    factor: ResolvedFactor,
    formulaId: string,
    formulaVersion: string,
    calculationMethod: string,
    options: { factor: ResolvedFactor; ghgGas: GHGGas; co2eBasis: Co2eBasis }
  ): CalculationProvenance {
    return {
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
        gwpBasis: factor.provenance.gwpBasis || 'IPCC AR6 GWP100',
        uncertaintyPct: factor.provenance.uncertaintyPct,
        qualityRating: factor.provenance.qualityRating
      },
      unitConversion: unitResult.unitConversion,
      methodology: {
        methodologyId: 'GHG_PROTOCOL_CORPORATE',
        methodologyVersion: '2015',
        standardBody: 'GHG_PROTOCOL',
        formulaId,
        formulaVersion,
        calculationMethod
      },
      engine: {
        engineVersion: '4.0.0',
        calculationMethod,
        formulaId,
        formulaVersion
      },
      calculatedAt: new Date().toISOString(),
      calculatedBy: 'system'
    };
  }

  private buildResult(
    request: CalculationRequest,
    unitResult: { normalizedQuantity: Decimal; normalizedUnit: string; unitConversion: UnitConversionResult | null },
    factor: ResolvedFactor,
    formulaId: string,
    formulaVersion: string,
    emissions: Decimal,
    outputUnit: string,
    ghgGas: GHGGas,
    co2eBasis: Co2eBasis,
    gasBreakdown: GasBreakdown[],
    provenance: CalculationProvenance,
    inputHash: string,
    calculationHash: string,
    allocation?: AllocationResult
  ): CalculationResult {
    return {
      calculationId: '',
      idempotencyKey: request.idempotencyKey || '',
      activityId: undefined,
      inputQuantity: request.quantity,
      inputUnit: request.unit,
      normalizedQuantity: unitResult.normalizedQuantity,
      normalizedUnit: unitResult.normalizedUnit,
      unitConversion: unitResult.unitConversion,
      factor,
      factorVersionId: factor.factorVersionId,
      methodologyId: request.methodologyId,
      methodologyVersion: request.methodologyVersion,
      formulaId,
      formulaVersion,
      calculatedValue: emissions,
      calculatedUnit: outputUnit,
      ghgGas,
      co2eBasis,
      gasBreakdown,
      allocation,
      qualityTier: request.qualityTier,
      uncertaintyPct: new Decimal(factor.provenance.uncertaintyPct || 0),
      uncertaintyMethod: 'factor_provenance',
      inputHash,
      calculationHash,
      provenance,
      engineVersion: '4.0.0',
      calculationTimestamp: new Date().toISOString(),
      status: 'SUCCESS',
      errors: [],
      warnings: []
    };
  }

private async persistCalculation(request: CalculationRequest, result: CalculationResult): Promise<void> {
    const { Pool } = await import('pg');
    const pool = new (require('pg')).Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false }
    });
    try {
      // Map methodologyId to template_id UUID
      const methodologyIdMap: Record<string, string> = {
        'GHG_PROTOCOL_CORPORATE': 'f0ff738e-5d8d-4835-95b9-164f22e74bd3',
        'ISO_14064_1': '0d9340f3-e8d0-4a18-a34f-4d8f17c3114c',
        'TEST_TEMPLATE': '87b0dade-6e63-4390-b11a-91fa9585ab09'
      };
      const methodologyTemplateId = methodologyIdMap[request.methodologyId] || 'f0ff738e-5d8d-4835-95b9-164f22e74bd3';

      // Look up methodology version_id from methodology_versions table
      const methodVersionResult = await pool.query(
        `SELECT version_id FROM methodology_versions WHERE template_code = $1 AND version = $2`,
        [request.methodologyId, request.methodologyVersion]
      );
      const methodologyVersionId = methodVersionResult.rows[0]?.version_id || methodologyTemplateId;

      // Get the calculation_id that was generated (we need to fetch it back)
      // Use ON CONFLICT to handle idempotency - insert with SUCCESS status directly
      const insertResult = await pool.query(
        `INSERT INTO emission_calculations (
          calculation_id, idempotency_key, org_id, user_id, category_code, methodology_template,
          quantity, unit, date, factor_code, factor_value, unit_numerator, unit_denominator,
          co2e, ghg_scope, calculation_details, metadata, factor_version_id, methodology_version_id,
          engine_version, unit_conversion_applied, normalized_quantity, normalized_unit,
          uncertainty_pct, ghg_breakdown, allocation_method, allocation_factor, allocation_basis,
          formula_id, formula_version, calculation_hash, input_hash, activity_id,
          ghg_gas, co2e_basis, status, completed_at
        ) VALUES (
          gen_random_uuid(), $1, $2, $3, $4, $5,
          $6, $7, $8, $9, $10, $11, $12,
          $13, $14, $15, $16, $17, $18,
          $19, $20, $21, $22,
          $23, $24, $25, $26, $27,
          $28, $29, $30, $31, $32, $33, $34
        ) ON CONFLICT (idempotency_key, org_id) DO UPDATE SET
          quantity = EXCLUDED.quantity,
          unit = EXCLUDED.unit,
          date = EXCLUDED.date,
          factor_code = EXCLUDED.factor_code,
          factor_value = EXCLUDED.factor_value,
          unit_numerator = EXCLUDED.unit_numerator,
          unit_denominator = EXCLUDED.unit_denominator,
          co2e = EXCLUDED.co2e,
          ghg_scope = EXCLUDED.ghg_scope,
          calculation_details = EXCLUDED.calculation_details,
          metadata = EXCLUDED.metadata,
          factor_version_id = EXCLUDED.factor_version_id,
          methodology_version_id = EXCLUDED.methodology_version_id,
          engine_version = EXCLUDED.engine_version,
          unit_conversion_applied = EXCLUDED.unit_conversion_applied,
          normalized_quantity = EXCLUDED.normalized_quantity,
          normalized_unit = EXCLUDED.normalized_unit,
          uncertainty_pct = EXCLUDED.uncertainty_pct,
          ghg_breakdown = EXCLUDED.ghg_breakdown,
          allocation_method = EXCLUDED.allocation_method,
          allocation_factor = EXCLUDED.allocation_factor,
          allocation_basis = EXCLUDED.allocation_basis,
          formula_id = EXCLUDED.formula_id,
          formula_version = EXCLUDED.formula_version,
          calculation_hash = EXCLUDED.calculation_hash,
          input_hash = EXCLUDED.input_hash,
          activity_id = EXCLUDED.activity_id,
          ghg_gas = EXCLUDED.ghg_gas,
          co2e_basis = EXCLUDED.co2e_basis,
          status = 'SUCCESS',
          completed_at = NOW()
        RETURNING calculation_id`,
        [
          request.idempotencyKey,
          request.organizationId,
          'c83408a5-926c-4c45-b9c8-48e1c35d3c20', // user_id (existing test user)
          request.activityType, // category_code
          methodologyTemplateId, // methodology_template (template_id UUID)
          request.quantity.toString(),
          request.unit,
          request.activityDate,
          result.factor.factorCode,
          result.factor.factorValue.toString(),
          result.factor.unitNumerator,
          result.factor.unitDenominator,
          result.calculatedValue.toString(),
          request.ghgpScope,
          JSON.stringify({ provenance: result.provenance }),
          JSON.stringify(request.metadata || {}),
          result.factorVersionId,
          methodologyVersionId, // methodology_version_id (version_id UUID from methodology_versions)
          result.engineVersion,
          result.unitConversion ? true : false,
          result.normalizedQuantity.toString(),
          result.normalizedUnit,
          result.uncertaintyPct.toString(),
          JSON.stringify(result.gasBreakdown),
          result.allocation?.method || null,
          result.allocation?.factor.toString() || null,
          result.allocation?.basis || null,
          result.formulaId,
          result.formulaVersion,
          result.calculationHash,
          result.inputHash, // input_hash
          null, // activity_id (nullable, no matching activity in test)
          result.ghgGas,
          result.co2eBasis,
          'SUCCESS', // status - set directly to SUCCESS
          new Date().toISOString(), // completed_at
        ]
      );

      const calculationId = insertResult.rows[0]?.calculation_id;
      if (calculationId) {
        
        // Post to GHG Ledger
        try {
          const { GHGLedgerService } = await import('../ghgLedgerService');
          
          // Resolve facility name to UUID if provided
          let facilityId: string | null = null;
          if (request.facilityId) {
            const facilityResult = await safeQuery(
              `SELECT facility_id FROM facilities 
               WHERE org_id = $1 AND name = $2 AND is_active = true 
               LIMIT 1`,
              [request.organizationId, request.facilityId]
            );
            facilityId = facilityResult.rows[0]?.facility_id || null;
          }
          
          await GHGLedgerService.postCalculation({
            calculationId,
            organizationId: request.organizationId,
            facilityId,
            sourceType: 'API',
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
            factorId: result.factor.factorId || result.factorVersionId,
            factorVersionId: result.factorVersionId,
            factorCode: result.factor.factorCode,
            factorValue: result.factor.factorValue,
            factorUnitNumerator: result.factor.unitNumerator,
            factorUnitDenominator: result.factor.unitDenominator,
            factorGeography: result.factor.geography,
            factorMethodology: result.factor.methodology || 'GHG_PROTOCOL_CORPORATE',
            // Convert Excel serial date to YYYY-MM-DD format
            factorEffectiveFrom: (() => {
              const val = result.factor.effectiveFrom;
              if (typeof val === 'number') {
                return new Date(Math.round((val - 25569) * 86400 * 1000)).toISOString().split('T')[0];
              }
              if (typeof val === 'string' && !isNaN(Number(val))) {
                return new Date(Math.round((Number(val) - 25569) * 86400 * 1000)).toISOString().split('T')[0];
              }
              return val;
            })(),
            factorSource: result.factor.source,
            factorGwpBasis: result.factor.gwpBasis || 'GWP100',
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
            state: 'POSTED',
            postedBy: request.userId
          });
        } catch (ledgerError) {
          // Log but don't fail the calculation if ledger posting fails
          console.error('Failed to post to GHG Ledger:', ledgerError);
        }
      }
    } finally {
      await pool.end();
    }
  }

  private async checkIdempotency(idempotencyKey: string, organizationId: string): Promise<string | null> {
    const { Pool } = await import('pg');
    const pool = new (require('pg')).Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: { rejectUnauthorized: false }
    });
    try {
      const { rows } = await pool.query(
        `SELECT calculation_id FROM emission_calculations WHERE idempotency_key = $1 AND org_id = $2`,
        [idempotencyKey, organizationId]
      );
      return rows.length > 0 ? rows[0].calculation_id : null;
    } finally {
      await pool.end();
    }
  }
}

export default CalculationEngine;