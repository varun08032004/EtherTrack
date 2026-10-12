import { Decimal } from 'decimal.js';

/**
 * ============================================================
 * CALCULATION ENGINE - CANONICAL DOMAIN MODEL
 * ============================================================
 * 
 * This file contains the canonical domain contracts for the
 * Deterministic Calculation Engine. All services must conform
 * to these interfaces.
 * 
 * ============================================================
 */

// ============================================================
// PRIMITIVE TYPES (single definitions only)
// ============================================================

export type QualityTier = 'MEASURED' | 'ESTIMATED' | 'DERIVED' | 'ASSUMED';

export type CalculationMethod = 
  | 'ACTIVITY_FACTOR'
  | 'MASS_BALANCE'
  | 'STOICHIOMETRIC'
  | 'FUEL_ANALYSIS'
  | 'SPEND_BASED'
  | 'SUPPLIER_SPECIFIC'
  | 'ALLOCATION';

export type CalculationStatus = 'SUCCESS' | 'FAILED' | 'PARTIAL';

export type GHGGas = 
  | 'CO2' 
  | 'CH4' 
  | 'N2O' 
  | 'HFC-134a' 
  | 'HFC-23' 
  | 'CF4' 
  | 'C2F6' 
  | 'SF6' 
  | 'NF3' 
  | 'CO2e';

export type Co2eBasis = 'GWP100' | 'GWP20' | 'GWP500' | 'DIRECT';

// ============================================================
// COMPOUND UNIT TYPES
// ============================================================

export interface UnitComponent {
  unit: string;
  exponent: number;
}

export interface CompoundUnit {
  numerator: UnitComponent[];
  denominator: UnitComponent[];
  raw: string;
}

export interface DimensionVector {
  ENERGY: number;
  MASS: number;
  VOLUME: number;
  DISTANCE: number;
  AREA: number;
  TIME: number;
  MONEY: number;
  QUANTITY: number;
  POWER: number;
  EMISSION_FACTOR: number;
  DENSITY: number;
  TEMPERATURE: number;
  EMISSIONS: number;
  OTHER: number;
  EMISSION_MASS: number;
  EMISSION_MASS_CO2E: number;
}

// ============================================================
// CALCULATION REQUEST / RESULT
// ============================================================

export interface ConvertParams {
  value: number | string | Decimal;
  fromUnit: string;
  toUnit: string;
  methodology?: string;
  methodologyVersion?: string;
  date?: string;
}

export interface UnitConversionResult {
  fromUnit: string;
  toUnit: string;
  conversionId: string | null;
  version: string;
  methodology: string | null;
  methodologyVersion: string | null;
  multiplier: Decimal;
  offset: Decimal;
  appliedAt: string;
  precision: number;
}

export interface ResolvedFactor {
  factorId: string;
  factorVersionId: string;
  factorCode: string;
  factorValue: Decimal;
  unitNumerator: string;
  unitDenominator: string;
  source: string;
  sourceVersion: string | null;
  publisher: string | null;
  geography: string;
  region: string | null;
  sector: string | null;
  scope: 1 | 2 | 3;
  category: string;
  subCategory: string | null;
  methodology: string | null;
  methodologyVersion: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  provenance: {
    publisher: string | null;
    sourceDocumentUrl: string | null;
    methodology: string | null;
    gwpBasis: string | null;
    uncertaintyPct: Decimal | null;
    qualityRating: string | null;
  };
  status: string;
}

export interface ConsolidationBoundary {
  organizationId: string;
  approach: 'equity_share' | 'financial_control' | 'operational_control';
  includedFacilityIds: string[];
  includedBusinessUnitIds: string[];
  includedOrgIds: string[];
}

export interface CalculationRequest {
  calculationId?: string;
  idempotencyKey?: string;
  organizationId: string;
  businessUnitId?: string;
  facilityId?: string;
  assetId?: string;
  emissionSourceId?: string;
  activityType: string;
  ghgpScope: 1 | 2 | 3;
  ghgpCategory: string;
  activitySubtype?: string;
  quantity: Decimal;
  unit: string;
  activityDate: string;
  activityStart?: string;
  activityEnd?: string;
  reportingPeriodId?: string;
  methodologyId: string;
  methodologyVersion: string;
  factorCode?: string;
  factorVersionId?: string;
  qualityTier: QualityTier;
  evidenceIds?: string[];
  calculationMethod: CalculationMethod;
  formulaId?: string;
  formulaVersion?: string;
  metadata?: Record<string, any>;
  requestedBy: string;
  requestedAt: string;
  geography?: string;
  sector?: string;
  consolidationBoundary?: ConsolidationBoundary;
}

export interface GasBreakdown {
  gas: GHGGas;
  value: Decimal;
  unit: string;
  gwp: number;
  gwpBasis: string;
}

export interface AllocationResult {
  method: string;
  factor: Decimal;
  basis: string;
  allocatedValue: Decimal;
  allocatedUnit: string;
}

export interface CalculationProvenance {
  factor: {
    factorId: string;
    factorVersionId: string;
    factorCode: string;
    factorValue: Decimal;
    unitNumerator: string;
    unitDenominator: string;
    source: string;
    sourceVersion: string | null;
    publisher: string | null;
    geography: string;
    region: string | null;
    sector: string | null;
    methodology: string | null;
    methodologyVersion: string | null;
    effectiveFrom: string;
    effectiveTo: string | null;
    gwpBasis: string;
    uncertaintyPct: Decimal | null;
    qualityRating: string | null;
  };
  unitConversion: {
    fromUnit: string;
    toUnit: string;
    conversionId: string | null;
    version: string;
    methodology: string | null;
    methodologyVersion: string | null;
    multiplier: Decimal;
    offset: Decimal;
    appliedAt: string;
    precision: number;
  } | null;
  methodology: {
    methodologyId: string;
    methodologyVersion: string;
    standardBody: string;
    formulaId: string;
    formulaVersion: string;
    calculationMethod: string;
  };
  engine: {
    engineVersion: string;
    calculationMethod: string;
    formulaId: string;
    formulaVersion: string;
  };
  calculatedAt: string;
  calculatedBy: string;
}

export interface CalculationErrorDetail {
  code: string;
  message: string;
  field?: string;
  details?: Record<string, any>;
}

export interface CalculationWarning {
  code: string;
  message: string;
  field?: string;
  details?: Record<string, any>;
}

export interface CalculationResult {
  calculationId: string;
  idempotencyKey: string;
  activityId?: string;
  inputQuantity: Decimal;
  inputUnit: string;
  normalizedQuantity: Decimal;
  normalizedUnit: string;
  unitConversion: UnitConversionResult | null;
  factor: ResolvedFactor;
  factorVersionId: string;
  methodologyId: string;
  methodologyVersion: string;
  formulaId: string;
  formulaVersion: string;
  calculatedValue: Decimal;
  calculatedUnit: string;
  ghgGas: GHGGas;
  co2eBasis: Co2eBasis;
  gasBreakdown: GasBreakdown[];
  allocation?: AllocationResult;
  qualityTier: QualityTier;
  uncertaintyPct: Decimal;
  uncertaintyMethod: string;
  inputHash: string;
  calculationHash: string;
  provenance: CalculationProvenance;
  engineVersion: string;
  calculationTimestamp: string;
  status: CalculationStatus;
  errors?: CalculationErrorDetail[];
  warnings?: CalculationWarning[];
}

// ============================================================
// CALCULATION ERROR CODES
// ============================================================

export const CalculationErrorCode = {
  CALCULATION_INPUT_INVALID: 'CALCULATION_INPUT_INVALID',
  ACTIVITY_NOT_NORMALIZED: 'ACTIVITY_NOT_NORMALIZED',
  FACTOR_NOT_FOUND: 'FACTOR_NOT_FOUND',
  FACTOR_AMBIGUOUS: 'FACTOR_AMBIGUOUS',
  FACTOR_VERSION_NOT_FOUND: 'FACTOR_VERSION_NOT_FOUND',
  FACTOR_EXPIRED: 'FACTOR_EXPIRED',
  FACTOR_VERSION_INVALID_FOR_DATE: 'FACTOR_VERSION_INVALID_FOR_DATE',
  FACTOR_CODE_MISMATCH: 'FACTOR_CODE_MISMATCH',
  UNIT_INCOMPATIBLE: 'UNIT_INCOMPATIBLE',
  UNIT_CONVERSION_FAILED: 'UNIT_CONVERSION_FAILED',
  METHODOLOGY_NOT_FOUND: 'METHODOLOGY_NOT_FOUND',
  METHODOLOGY_VERSION_NOT_FOUND: 'METHODOLOGY_VERSION_NOT_FOUND',
  METHODOLOGY_INACTIVE: 'METHODOLOGY_INACTIVE',
  METHODOLOGY_FACTOR_MISMATCH: 'METHODOLOGY_FACTOR_MISMATCH',
  FORMULA_NOT_SUPPORTED: 'FORMULA_NOT_SUPPORTED',
  FORMULA_VERSION_NOT_FOUND: 'FORMULA_VERSION_NOT_FOUND',
  FORMULA_INACTIVE: 'FORMULA_INACTIVE',
  FORMULA_METHOD_MISMATCH: 'FORMULA_METHOD_MISMATCH',
  FORMULA_GAS_MISMATCH: 'FORMULA_GAS_MISMATCH',
  ENGINE_VERSION_NOT_FOUND: 'ENGINE_VERSION_NOT_FOUND',
  INVALID_QUANTITY: 'INVALID_QUANTITY',
  NEGATIVE_QUANTITY_NOT_ALLOWED: 'NEGATIVE_QUANTITY_NOT_ALLOWED',
  PRECISION_ERROR: 'PRECISION_ERROR',
  MISSING_REQUIRED_PARAMETER: 'MISSING_REQUIRED_PARAMETER',
  BOUNDARY_RESOLUTION_FAILED: 'BOUNDARY_RESOLUTION_FAILED',
  CALCULATION_ALREADY_EXISTS: 'CALCULATION_ALREADY_EXISTS',
  CALCULATION_INTEGRITY_FAILURE: 'CALCULATION_INTEGRITY_FAILURE',
  UNSUPPORTED_CALCULATION_METHOD: 'UNSUPPORTED_CALCULATION_METHOD',
  UNSUPPORTED_GAS: 'UNSUPPORTED_GAS',
  GWP_BASIS_MISMATCH: 'GWP_BASIS_MISMATCH',
  ALLOCATION_FAILED: 'ALLOCATION_FAILED',
  IDEMPOTENCY_VERSION_CONFLICT: 'IDEMPOTENCY_VERSION_CONFLICT',
  VERSION_PINNING_REQUIRED: 'VERSION_PINNING_REQUIRED',
} as const;

export type CalculationErrorCode = typeof CalculationErrorCode[keyof typeof CalculationErrorCode];

export class CalculationError extends Error {
  constructor(
    message: string,
    public readonly code: CalculationErrorCode,
    public readonly details?: Record<string, any>
  ) {
    super(message);
    this.name = 'CalculationError';
    Object.setPrototypeOf(this, CalculationError.prototype);
  }
}

export function isCalculationError(error: unknown): error is CalculationError {
  return error instanceof CalculationError;
}

// ============================================================
// CALCULATION FORMULA REGISTRY
// ============================================================

export interface CalculationFormula {
  formulaId: string;
  formulaVersion: string;
  name: string;
  description: string;
  calculationMethod: CalculationMethod;
  supportedGases: string[];
  formulaExpression: string;
  parameters: Record<string, any>;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export class CalculationFormulaClass {
  formulaId: string;
  formulaVersion: string;
  name: string;
  description: string;
  calculationMethod: CalculationMethod;
  supportedGases: string[];
  formulaExpression: string;
  parameters: Record<string, any>;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;

  constructor(data: {
    formulaId: string;
    formulaVersion: string;
    name: string;
    description: string;
    calculationMethod: CalculationMethod;
    supportedGases: string[];
    formulaExpression: string;
    parameters: Record<string, any>;
    isActive: boolean;
  }) {
    this.formulaId = data.formulaId;
    this.formulaVersion = data.formulaVersion;
    this.name = data.name;
    this.description = data.description;
    this.calculationMethod = data.calculationMethod;
    this.supportedGases = data.supportedGases;
    this.formulaExpression = data.formulaExpression;
    this.parameters = data.parameters;
    this.isActive = data.isActive;
    this.createdAt = new Date().toISOString();
    this.updatedAt = new Date().toISOString();
  }
}

export class CalculationFormulaRegistry {
  private formulas: Map<string, CalculationFormula> = new Map();

  register(formula: CalculationFormula): void {
    const key = `${formula.formulaId}@${formula.formulaVersion}`;
    this.formulas.set(key, formula);
  }

  get(formulaId: string, version?: string): CalculationFormula | null {
    if (version) {
      return this.formulas.get(`${formulaId}@${version}`) || null;
    }
    let latest: CalculationFormula | null = null;
    for (const formula of this.formulas.values()) {
      if (formula.formulaId === formulaId) {
        if (!latest || this.compareVersions(formula.formulaVersion, latest.formulaVersion) > 0) {
          latest = formula;
        }
      }
    }
    return latest;
  }

  getByMethod(method: CalculationMethod): CalculationFormula[] {
    const results: CalculationFormula[] = [];
    for (const formula of this.formulas.values()) {
      if (formula.calculationMethod === method && formula.isActive) {
        results.push(formula);
      }
    }
    return results;
  }

  private compareVersions(a: string, b: string): number {
    const aParts = a.split('.').map(Number);
    const bParts = b.split('.').map(Number);
    for (let i = 0; i < Math.max(aParts.length, bParts.length); i++) {
      const aPart = aParts[i] || 0;
      const bPart = bParts[i] || 0;
      if (aPart !== bPart) return aPart - bPart;
    }
    return 0;
  }
}

// ============================================================
// ENGINE VERSION
// ============================================================

export const ENGINE_VERSION = '4.0.0';

export interface CalculationEngineVersion {
  engineVersion: string;
  releaseDate: string;
  changelog: string;
  isActive: boolean;
  preservedSpecification: any;
}

// ============================================================
// FORMULA REGISTRY CONSTANTS
// ============================================================

export const FORMULA_ACTIVITY_FACTOR_V1 = 'ACTIVITY_FACTOR_V1';
export const FORMULA_MASS_BALANCE_V1 = 'MASS_BALANCE_V1';
export const FORMULA_STOICHIOMETRIC_V1 = 'STOICHIOMETRIC_V1';
export const FORMULA_FUEL_ANALYSIS_V1 = 'FUEL_ANALYSIS_V1';
export const FORMULA_SPEND_BASED_V1 = 'SPEND_BASED_V1';
export const FORMULA_SUPPLIER_SPECIFIC_V1 = 'SUPPLIER_SPECIFIC_V1';
export const FORMULA_ALLOCATION_V1 = 'ALLOCATION_V1';
export const FORMULA_VERSION = '1.0.0';

// ============================================================
// GAS GWP REFERENCE
// ============================================================

export interface GasGwpReference {
  gasCode: string;
  gasName: string;
  chemicalFormula: string;
  gwp100_ar4: number;
  gwp100_ar5: number;
  gwp100_ar6: number;
  gwp20_ar6: number;
  gwp500_ar6: number;
  isActive: boolean;
}

// ============================================================
// RE-EXPORTS
// ============================================================

export { Decimal } from 'decimal.js';