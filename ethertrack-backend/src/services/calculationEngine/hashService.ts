import { createHash } from 'crypto';
import { Decimal } from 'decimal.js';
import type { CalculationRequest } from './domain';
import type { ResolvedFactor, UnitConversionResult, AllocationResult, GHGGas, Co2eBasis } from './domain';

export interface CanonicalInput {
  activityType: string;
  ghgpScope: 1 | 2 | 3;
  ghgpCategory: string;
  quantity: string;
  unit: string;
  activityDate: string;
  methodologyId: string;
  methodologyVersion: string;
  qualityTier: string;
  calculationMethod: string;
  organizationId: string;
  geography?: string;
  sector?: string;
  factorCode?: string;
  formulaId?: string;
  formulaVersion?: string;
}

export interface CanonicalCalculation {
  normalizedQuantity: string;
  normalizedUnit: string;
  factorVersionId: string;
  factorValue: string;
  factorUnitDenominator: string;
  methodologyVersion: string;
  formulaId: string;
  formulaVersion: string;
  calculationMethod: string;
  engineVersion: string;
  qualityTier: string;
  ghgGas: string;
  co2eBasis: string;
  allocation: {
    method: string;
    factor: string;
    basis: string;
  } | null;
  activityDate?: string;
}

export interface HashResult {
  inputHash: string;
  calculationHash: string;
}

export class HashService {
  private static readonly ENGINE_VERSION = '4.0.0';
  private static readonly HASH_ALGORITHM = 'sha256';

  /**
   * Canonicalize a CalculationRequest for deterministic hashing
   * Only includes deterministic fields that affect the calculation result
   */
  static canonicalizeInput(request: CalculationRequest): CanonicalInput {
    const canonical = {
      activityType: request.activityType,
      ghgpScope: request.ghgpScope,
      ghgpCategory: request.ghgpCategory,
      quantity: new Decimal(request.quantity).toString(),
      unit: request.unit,
      activityDate: request.activityDate,
      methodologyId: request.methodologyId,
      methodologyVersion: request.methodologyVersion,
      qualityTier: request.qualityTier,
      calculationMethod: request.calculationMethod,
      organizationId: request.organizationId,
      geography: request.geography,
      sector: request.sector,
      factorCode: request.factorCode,
      formulaId: request.formulaId,
      formulaVersion: request.formulaVersion,
    };
    return this.sortObjectKeys(canonical);
  }

  /**
   * Canonicalize calculation result for deterministic hashing
   * Includes all deterministic outputs and parameters
   */
  static canonicalizeCalculation(params: {
    normalizedQuantity: Decimal;
    normalizedUnit: string;
    factorVersionId: string;
    factorValue: Decimal;
    factorUnitDenominator: string;
    methodologyVersion: string;
    formulaId: string;
    formulaVersion: string;
    calculationMethod: string;
    qualityTier: string;
    ghgGas: GHGGas;
    co2eBasis: Co2eBasis;
    allocation: AllocationResult | null;
    activityDate?: string;
  }): CanonicalCalculation {
    return {
      normalizedQuantity: params.normalizedQuantity.toString(),
      normalizedUnit: params.normalizedUnit,
      factorVersionId: params.factorVersionId,
      factorValue: params.factorValue.toString(),
      factorUnitDenominator: params.factorUnitDenominator,
      methodologyVersion: params.methodologyVersion,
      formulaId: params.formulaId,
      formulaVersion: params.formulaVersion,
      calculationMethod: params.calculationMethod,
      engineVersion: this.ENGINE_VERSION,
      qualityTier: params.qualityTier,
      ghgGas: params.ghgGas,
      co2eBasis: params.co2eBasis,
      allocation: params.allocation ? {
        method: params.allocation.method,
        factor: params.allocation.factor.toString(),
        basis: params.allocation.basis,
      } : null,
      activityDate: params.activityDate,
    };
  }

  /**
   * Generate deterministic SHA-256 hash from canonical input
   * Uses stable JSON serialization (sorted keys) for consistency
   */
  static hashCanonicalInput(input: CanonicalInput): string {
    const sorted = this.sortObjectKeys(input);
    return createHash(this.HASH_ALGORITHM).update(JSON.stringify(sorted)).digest('hex');
  }

  /**
   * Generate deterministic SHA-256 hash from canonical calculation
   */
  static hashCanonicalCalculation(calc: CanonicalCalculation): string {
    const sorted = this.sortObjectKeys(calc);
    return createHash(this.HASH_ALGORITHM).update(JSON.stringify(sorted)).digest('hex');
  }

  /**
   * Generate both input hash and calculation hash for a calculation
   */
  static generateHashes(
    request: CalculationRequest,
    calculationParams: {
      normalizedQuantity: Decimal;
      normalizedUnit: string;
      factor: ResolvedFactor;
      unitConversion: UnitConversionResult | null;
      formulaId: string;
      formulaVersion: string;
      qualityTier: string;
      ghgGas: GHGGas;
      co2eBasis: Co2eBasis;
      allocation: AllocationResult | null;
    }
  ): HashResult {
    const canonicalInput = this.canonicalizeInput(request);
    const inputHash = this.hashCanonicalInput(canonicalInput);

    const canonicalCalculation = this.canonicalizeCalculation({
      normalizedQuantity: calculationParams.normalizedQuantity,
      normalizedUnit: calculationParams.normalizedUnit,
      factorVersionId: calculationParams.factor.factorVersionId,
      factorValue: calculationParams.factor.factorValue,
      factorUnitDenominator: calculationParams.factor.unitDenominator,
      methodologyVersion: request.methodologyVersion,
      formulaId: calculationParams.formulaId,
      formulaVersion: calculationParams.formulaVersion,
      calculationMethod: request.calculationMethod,
      qualityTier: calculationParams.qualityTier,
      ghgGas: calculationParams.ghgGas,
      co2eBasis: calculationParams.co2eBasis,
      allocation: calculationParams.allocation,
      activityDate: request.activityDate,
    });
    const calculationHash = this.hashCanonicalCalculation(canonicalCalculation);

    return { inputHash, calculationHash };
  }

  /**
   * Verify that a calculation's hashes match the expected values
   * Used for tamper detection
   */
  static verifyHashes(
    request: CalculationRequest,
    calculationParams: {
      normalizedQuantity: Decimal;
      normalizedUnit: string;
      factor: ResolvedFactor;
      unitConversion: UnitConversionResult | null;
      formulaId: string;
      formulaVersion: string;
      qualityTier: string;
      ghgGas: GHGGas;
      co2eBasis: Co2eBasis;
      allocation: AllocationResult | null;
    },
    expectedInputHash: string,
    expectedCalculationHash: string
  ): { valid: boolean; inputHashMatch: boolean; calculationHashMatch: boolean } {
    const { inputHash, calculationHash } = this.generateHashes(request, calculationParams);
    return {
      valid: inputHash === expectedInputHash && calculationHash === expectedCalculationHash,
      inputHashMatch: inputHash === expectedInputHash,
      calculationHashMatch: calculationHash === expectedCalculationHash,
    };
  }

  /**
   * Deep sort object keys for deterministic JSON serialization
   * Handles nested objects and arrays
   */
  private static sortObjectKeys(obj: any): any {
    if (obj === null || obj === undefined) {
      return obj;
    }
    if (Array.isArray(obj)) {
      return obj.map(item => this.sortObjectKeys(item));
    }
    if (typeof obj === 'object') {
      const sorted: Record<string, any> = {};
      for (const key of Object.keys(obj).sort()) {
        sorted[key] = this.sortObjectKeys(obj[key]);
      }
      return sorted;
    }
    return obj;
  }
}

export default HashService;