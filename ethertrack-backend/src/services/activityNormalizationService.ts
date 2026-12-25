import { Decimal } from 'decimal.js';
import { 
  CalculationMethod, 
  QualityTier, 
  CalculationMethodType,
  GHGGas,
  Co2eBasis,
  QualityTierType,
  CalculationMethodType,
  QualityTierType as QualityTierEnum
} from '../calculationEngine/domain';
import { 
  UnitConversionService,
  CompoundUnitService 
} from './unitConversionService';
import { FactorResolutionService, ResolvedFactor } from './factorResolutionService';
import { UnitConversionService as UCS } from './unitConversionService';

/**
 * ============================================================
 * ACTIVITY NORMALIZATION SERVICE - CANONICAL CONTRACTS
 * ============================================================
 * 
 * This service handles the normalization of raw activity data
 * into canonical form suitable for emission calculation.
 * 
 * It performs:
 * 1. Activity type classification and validation
 * 2. Unit normalization and conversion
 * 3. Quantity validation and normalization
 * 4. Date validation and standardization
 * 5. Scope/category determination
 * 6. Factor resolution preparation
 * 6. Quality tier assignment
 * 7. Geography/hierarchy resolution
 * ============================================================
 */

// ============================================================
// RAW ACTIVITY INPUT
// ============================================================

export interface RawActivityInput {
  /** Activity date in YYYY-MM-DD format */
  date: string;
  /** Activity type as provided by source (may be unnormalized) */
  activity: string;
  /** Quantity value */
  quantity: number | string | Decimal;
  /** Unit as provided by source */
  unit: string;
  /** GHG Scope (1, 2, or 3) */
  scope?: 1 | 2 | 3;
  /** GHG Category code */
  category?: string;
  /** Methodology ID */
  methodologyId?: string;
  /** Methodology version */
  methodologyVersion?: string;
  /** Quality tier */
  qualityTier?: QualityTier;
  /** Evidence IDs linked to this activity */
  evidenceIds?: string[];
  /** Facility ID */
  facilityId?: string;
  /** Asset ID */
  assetId?: string;
  /** Emission source ID */
  emissionSourceId?: string;
  /** Business unit ID */
  buId?: string;
  /** Reporting period ID */
  periodId?: string;
  /** Methodology version ID */
  methodologyVersionId?: string;
  /** Factor version ID */
  factorVersionId?: string;
  /** Factor code */
  factorCode?: string;
  /** Geography (country) */
  geography?: string;
  /** Sector */
  sector?: string;
  /** Calculation method */
  calculationMethod?: string;
  /** Formula ID */
  formulaId?: string;
  /** Formula version */
  formulaVersion?: string;
  /** Additional metadata */
  metadata?: Record<string, unknown>;
  /** Requested by */
  requestedBy?: string;
  /** Requested at */
  requestedAt?: string;
}

// ============================================================
// NORMALIZED ACTIVITY
// ============================================================

export interface NormalizedActivity {
  /** Canonical activity type */
  activityType: string;
  /** Normalized quantity (Decimal) */
  normalizedQuantity: Decimal;
  /** Normalized unit (canonical) */
  normalizedUnit: string;
  /** Original quantity as provided */
  originalQuantity: Decimal;
  /** Original unit as provided */
  originalUnit: string;
  /** Activity date in YYYY-MM-DD format */
  activityDate: string;
  /** GHG Scope (1, 2, 3) */
  scope: 1 | 2 | 3;
  /** GHG Category code */
  ghgpCategoryCode: string;
  /** GHG Category name */
  ghgpCategory: string;
  /** GHG Gas */
  ghgGas: string;
  /** Methodology ID */
  methodologyId: string;
  /** Methodology version */
  methodologyVersion: string;
  /** Quality tier */
  qualityTier: QualityTier;
  /** Factor resolution result */
  factorResolution: FactorResolutionResult | null;
  /** Normalized unit */
  normalizedUnit: string;
  /** Normalized quantity */
  normalizedQuantity: Decimal;
  /** Facility ID */
  facilityId?: string;
  /** Asset ID */
  assetId?: string;
  /** Emission source ID */
  emissionSourceId?: string;
  /** Business unit ID */
  buId?: string;
  /** Period ID */
  periodId?: string;
  /** Quality tier */
  qualityTier: QualityTier;
  /** Geography */
  geography?: string;
  /** Sector */
  sector?: string;
  /** Calculation method */
  calculationMethod: string;
  /** Formula ID */
  formulaId: string;
  /** Formula version */
  formulaVersion: string;
  /** Metadata */
  metadata?: Record<string, unknown>;
  /** Unit conversion info */
  unitConversion?: {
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
  };
}

// ============================================================
// FACTOR RESOLUTION RESULT
// ============================================================

export interface FactorResolutionResult {
  factorId: string;
  factorVersionId: string;
  factorCode: string;
  factorValue: Decimal;
  factorUnitNumerator: string;
  factorUnitDenominator: string;
  source: string;
  sourceVersion: string;
  publisher: string;
  geography: string;
  region: string | null;
  sector: string | null;
  scope: 1 | 2 | 3;
  category: string;
  methodology: string;
  methodologyVersion: string;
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

// ============================================================
// NORMALIZATION RESULT
// ============================================================

export interface NormalizationError {
  code: string;
  message: string;
  field?: string;
  severity: 'ERROR' | 'WARNING';
}

export interface NormalizationWarning {
  code: string;
  message: string;
  field?: string;
}

export interface NormalizationResult {
  success: boolean;
  activity?: NormalizedActivity;
  errors: NormalizationError[];
  warnings: NormalizationWarning[];
  /** Input hash for traceability */
  inputHash: string;
  /** Provenance information */
  provenance: {
    sourceActivity: string;
    sourceQuantity: Decimal;
    sourceUnit: string;
    unitConversionApplied: boolean;
    activityClassification: {
      matchedType: string;
      confidence: number;
      alternatives: Array<{ type: string; confidence: number }>;
    };
    unitConversion: {
      fromUnit: string;
      toUnit: string;
      multiplier: Decimal;
      conversionId: string | null;
    } | null;
    factorResolution: {
      factorId: string | null;
      factorCode: string | null;
      resolved: boolean;
      confidence: number;
    } | null;
    unitConversionApplied: boolean;
    quantityNormalized: boolean;
    dateNormalized: boolean;
    scopeInferred: boolean;
    categoryInferred: boolean;
    qualityTierAssigned: boolean;
  };
}

// ============================================================
// RAW ACTIVITY INPUT (EXTENDED)
// ============================================================

export interface RawActivityInputExtended extends RawActivityInput {
  /** Original raw payload for provenance */
  rawPayload?: Record<string, unknown>;
  /** Client-provided CO2e for audit */
  clientProvidedCo2e?: Decimal;
  /** Client-provided factor for audit */
  clientProvidedFactor?: Decimal;
  /** Client-provided factor code for audit */
  clientProvidedFactorCode?: string;
  /** Client-provided factor version ID for audit */
  clientProvidedFactorVersionId?: string;
}

// ============================================================
// ACTIVITY NORMALIZATION ENGINE
// ============================================================

export class ActivityNormalizationEngine {
  private unitConversionService: UCS;
  private compoundUnitService: CompoundUnitService;
  private initialized: boolean = false;

  constructor() {
    this.unitConversionService = new UCS();
    this.compoundUnitService = new CompoundUnitService();
  }

  /**
   * Initialize the normalization engine
   * Initializes dependent services
   */
  async initialize(): Promise<void> {
    if (this.initialized) return;
    
    await this.unitConversionService.initialize();
    await FactorResolutionService.initialize();
    this.initialized = true;
  }

  /**
   * Normalize a raw activity input into canonical form
   * 
   * @param rawInput - Raw activity input from ingestion
   * @returns NormalizationResult with normalized activity or errors
   */
  async normalize(rawInput: RawActivityInput): Promise<NormalizationResult> {
    if (!this.initialized) {
      await this.initialize();
    }

    const errors: NormalizationError[] = [];
    const warnings: NormalizationWarning[] = [];
    let activity: NormalizedActivity | undefined;

    try {
      // 1. Validate required fields
      const validationErrors = this.validateRequiredFields(rawInput);
      if (validationErrors.length > 0) {
        return {
          success: false,
          errors: validationErrors,
          warnings: [],
          inputHash: '',
          provenance: this.createEmptyProvenance()
        };
      }

      // 2. Classify activity type
      const activityClassification = this.classifyActivity(rawInput);
      if (!activityClassification.matchedType) {
        errors.push({
          code: 'UNKNOWN_ACTIVITY',
          message: `Unknown activity type: ${rawInput.activity}`,
          field: 'activity',
          severity: 'ERROR'
        });
        return this.createErrorResult(errors, warnings);
      }

      // 3. Normalize quantity and unit
      const quantityResult = this.normalizeQuantityAndUnit(rawInput);
      if (!quantityResult.success) {
        errors.push(...quantityResult.errors);
        warnings.push(...quantityResult.warnings);
      }

      // 4. Normalize date
      const dateResult = this.normalizeDate(rawInput);
      if (!dateResult.success) {
        errors.push(...dateResult.errors);
        warnings.push(...dateResult.warnings);
      }

      // 5. Normalize scope and category
      const scopeCategoryResult = this.normalizeScopeAndCategory(rawInput);
      if (!scopeCategoryResult.success) {
        errors.push(...scopeCategoryResult.errors);
        warnings.push(...scopeCategoryResult.warnings);
      }

      // 5.5 Resolve geography
      const geographyResult = this.resolveGeography(rawInput);

      // 6. Resolve factor (prepare for calculation)
      const factorResolution = await this.resolveFactor(rawInput);

      // 7. Build normalized activity
      const normalizedActivity = this.buildNormalizedActivity(rawInput);

      // 8. Validate completeness
      const completenessErrors = this.validateCompleteness(normalizedActivity);
      if (completenessErrors.length > 0) {
        errors.push(...completenessErrors);
      }

      // If we have critical errors, return failure
      if (errors.length > 0) {
        return this.createErrorResult(errors, warnings);
      }

      // Build provenance
      const provenance = this.buildProvenance(rawInput);

      return {
        success: true,
        activity: normalizedActivity,
        errors: [],
        warnings,
        inputHash: this.computeInputHash(rawInput),
        provenance: this.buildProvenanceObject(rawInput)
      };

    } catch (error: any) {
      return {
        success: false,
        errors: [{
          code: 'NORMALIZATION_FAILED',
          message: error.message || 'Unknown normalization error',
          severity: 'ERROR'
        }],
        warnings: [],
        inputHash: '',
        provenance: this.createEmptyProvenance()
      };
    }
  }

  // ============================================================
  // VALIDATION METHODS
  // ============================================================

  private validateRequiredFields(rawInput: RawActivityInput): NormalizationError[] {
    const errors: NormalizationError[] = [];

    if (!rawInput.activity || rawInput.activity.trim() === '') {
      errors.push({
        code: 'MISSING_ACTIVITY_TYPE',
        message: 'Activity type is required',
        field: 'activity',
        severity: 'ERROR'
      });
    }

    if (rawInput.quantity === undefined || rawInput.quantity === null || rawInput.quantity === '') {
      errors.push({
        code: 'MISSING_QUANTITY',
        message: 'Quantity is required',
        field: 'quantity',
        severity: 'ERROR'
      });
    } else {
      const qty = parseFloat(String(rawInput.quantity));
      if (isNaN(qty) || qty <= 0) {
        errors.push({
          code: 'INVALID_QUANTITY',
          message: 'Quantity must be a positive number',
          field: 'quantity',
          severity: 'ERROR'
        });
      }
    }

    if (!rawInput.unit || rawInput.unit.trim() === '') {
      errors.push({
        code: 'MISSING_UNIT',
        message: 'Unit is required',
        field: 'unit',
        severity: 'ERROR'
      });
    }

    if (!rawInput.date || rawInput.date.trim() === '') {
      errors.push({
        code: 'MISSING_DATE',
        message: 'Activity date is required',
        field: 'date',
        severity: 'ERROR'
      });
    }

    return errors;
  }

  // ============================================================
  // ACTIVITY CLASSIFICATION
  // ============================================================

  private classifyActivity(rawInput: RawActivityInput): {
    matchedType: string | null;
    confidence: number;
    alternatives: Array<{ type: string; confidence: number }>;
  } {
    const activity = rawInput.activity.toLowerCase().trim();
    
    // Exact match first
    const exactMatches: Record<string, string> = {
      'electricity': 'GRID_ELECTRICITY',
      'power': 'GRID_ELECTRICITY',
      'grid electricity': 'GRID_ELECTRICITY',
      'purchased electricity': 'GRID_ELECTRICITY',
      'diesel': 'DIESEL_COMBUSTION',
      'hsd': 'DIESEL_COMBUSTION',
      'high speed diesel': 'DIESEL_COMBUSTION',
      'petrol': 'PETROL_COMBUSTION',
      'gasoline': 'PETROL_COMBUSTION',
      'motor spirit': 'PETROL_COMBUSTION',
      'lpg': 'LPG_COMBUSTION',
      'liquefied petroleum gas': 'LPG_COMBUSTION',
      'cng': 'CNG_COMBUSTION',
      'compressed natural gas': 'CNG_COMBUSTION',
      'png': 'NATURAL_GAS_COMBUSTION',
      'piped natural gas': 'NATURAL_GAS_COMBUSTION',
      'natural gas': 'NATURAL_GAS_COMBUSTION',
      'natural_gas': 'NATURAL_GAS_COMBUSTION',
      'fuel oil': 'FUEL_OIL_COMBUSTION',
      'furnace oil': 'FUEL_OIL_COMBUSTION',
      'hfo': 'FUEL_OIL_COMBUSTION',
      'lfo': 'FUEL_OIL_COMBUSTION',
      'coal': 'COAL_COMBUSTION',
      'steam coal': 'COAL_COMBUSTION',
      'thermal coal': 'COAL_COMBUSTION',
      'biomass': 'BIOMASS_COMBUSTION',
      'wood': 'BIOMASS_COMBUSTION',
      'briquettes': 'BIOMASS_COMBUSTION',
      'pellets': 'BIOMASS_COMBUSTION',
      'bagasse': 'BIOMASS_COMBUSTION',
      'rice husk': 'BIOMASS_COMBUSTION',
      'diesel mobile': 'DIESEL_MOBILE',
      'petrol mobile': 'PETROL_MOBILE',
      'cng mobile': 'CNG_MOBILE',
      'atf': 'AVIATION_FUEL',
      'jet fuel': 'AVIATION_FUEL',
      'aviation turbine fuel': 'AVIATION_FUEL',
      'bunker fuel': 'MARINE_FUEL',
      'vlsfo': 'MARINE_FUEL',
      'lsfo': 'MARINE_FUEL',
      'mgo': 'MARINE_FUEL',
      'steam': 'PURCHASED_STEAM',
      'purchased steam': 'PURCHASED_STEAM',
      'heat': 'PURCHASED_HEAT',
      'district heating': 'PURCHASED_HEAT',
      'cooling': 'PURCHASED_COOLING',
      'district cooling': 'PURCHASED_COOLING',
      'refrigerant r22': 'REFRIGERANT_R22',
      'r22': 'REFRIGERANT_R22',
      'r-22': 'REFRIGERANT_R22',
      'r410a': 'REFRIGERANT_R410A',
      'r-410a': 'REFRIGERANT_R410A',
      'r32': 'REFRIGERANT_R32',
      'r-32': 'REFRIGERANT_R32',
      'r134a': 'REFRIGERANT_R134A',
      'r-134a': 'REFRIGERANT_R134A',
      'sf6': 'SF6_LEAKAGE',
      'sulfur hexafluoride': 'SF6_LEAKAGE',
      'cement': 'CEMENT_PRODUCTION',
      'clinker': 'CEMENT_PRODUCTION',
      'steel': 'STEEL_PRODUCTION',
      'aluminium': 'ALUMINIUM_PRODUCTION',
      'aluminum': 'ALUMINIUM_PRODUCTION',
      'purchased goods': 'PURCHASED_GOODS_SERVICES',
      'purchased_goods': 'PURCHASED_GOODS_SERVICES',
      'procurement': 'PURCHASED_GOODS_SERVICES',
      'capital goods': 'CAPITAL_GOODS',
      'well to tank': 'FUEL_ENERGY_UPSTREAM',
      'wtt': 'FUEL_ENERGY_UPSTREAM',
      'upstream fuel': 'FUEL_ENERGY_UPSTREAM',
      'inbound logistics': 'UPSTREAM_TRANSPORT',
      'upstream transport': 'UPSTREAM_TRANSPORT',
      'freight in': 'UPSTREAM_TRANSPORT',
      'freight': 'UPSTREAM_TRANSPORT',
      'waste': 'WASTE_DISPOSAL',
      'landfill': 'WASTE_DISPOSAL',
      'incineration': 'WASTE_DISPOSAL',
      'business travel': 'BUSINESS_TRAVEL_AIR',
      'business_travel': 'BUSINESS_TRAVEL_AIR',
      'air travel': 'BUSINESS_TRAVEL_AIR',
      'flight': 'BUSINESS_TRAVEL_AIR',
      'hotel stay': 'BUSINESS_TRAVEL_AIR',
      'employee commute': 'EMPLOYEE_COMMUTING',
      'commuting': 'EMPLOYEE_COMMUTING',
      'staff travel': 'EMPLOYEE_COMMUTING',
      'work from home': 'EMPLOYEE_COMMUTING',
      'wfh': 'EMPLOYEE_COMMUTING',
      'upstream leased assets': 'UPSTREAM_LEASED_ASSETS',
      'outbound logistics': 'DOWNSTREAM_TRANSPORT',
      'downstream transport': 'DOWNSTREAM_TRANSPORT',
      'distribution': 'DOWNSTREAM_TRANSPORT',
      'freight out': 'DOWNSTREAM_TRANSPORT',
      'delivery': 'DOWNSTREAM_TRANSPORT',
      'processing of sold products': 'PROCESSING_SOLD_PRODUCTS',
      'use of sold products': 'USE_OF_SOLD_PRODUCTS',
      'customer use': 'USE_OF_SOLD_PRODUCTS',
      'end of life': 'END_OF_LIFE_TREATMENT',
      'product disposal': 'END_OF_LIFE_TREATMENT',
      'recycling': 'END_OF_LIFE_TREATMENT',
      'downstream leased assets': 'DOWNSTREAM_LEASED_ASSETS',
      'franchises': 'FRANCHISES',
      'investments': 'INVESTMENTS',
      'portfolio emissions': 'INVESTMENTS',
      'financed emissions': 'INVESTMENTS',
    };

    // Exact match
    if (exactMatches[activity]) {
      return {
        matchedType: exactMatches[activity],
        confidence: 1.0,
        alternatives: []
      };
    }

    // Fuzzy match - check if activity contains any known keyword
    let bestMatch: { type: string; confidence: number } | null = null;
    const alternatives: Array<{ type: string; confidence: number }> = [];

    for (const [keyword, canonical] of Object.entries(exactMatches)) {
      if (activity.includes(keyword)) {
        const confidence = 0.7 + (keyword.length / activity.length) * 0.3;
        alternatives.push({ type: canonical, confidence });
        if (!bestMatch || confidence > bestMatch.confidence) {
          bestMatch = { type: canonical, confidence };
        }
      }
    }

    if (bestMatch) {
      return {
        matchedType: bestMatch.type,
        confidence: bestMatch.confidence,
        alternatives: alternatives.slice(0, 3).filter(a => a.type !== bestMatch!.type)
      };
    }

    return {
      matchedType: null,
      confidence: 0,
      alternatives: []
    };
  }

  // ============================================================
  // QUANTITY AND UNIT NORMALIZATION
  // ============================================================

  private normalizeQuantityAndUnit(rawInput: RawActivityInput): {
    success: boolean;
    errors: NormalizationError[];
    warnings: NormalizationWarning[];
    normalizedQuantity?: Decimal;
    normalizedUnit?: string;
    unitConversionApplied?: boolean;
    unitConversionMultiplier?: Decimal;
  } {
    const errors: NormalizationError[] = [];
    const warnings: NormalizationWarning[] = [];

    try {
      const quantity = new Decimal(String(rawInput.quantity).replace(/,/g, ''));
      const unit = rawInput.unit.trim().toLowerCase();

      if (quantity.isNaN() || quantity.lte(0)) {
        return {
          success: false,
          errors: [{
            code: 'INVALID_QUANTITY',
            message: 'Quantity must be a positive number',
            field: 'quantity',
            severity: 'ERROR'
          }],
          warnings: []
        };
      }

      // Normalize unit to canonical form
      const canonicalUnit = this.normalizeUnit(unit);
      
      if (!canonicalUnit) {
        return {
          success: false,
          errors: [{
            code: 'UNKNOWN_UNIT',
            message: `Unknown unit: ${rawInput.unit}`,
            field: 'unit',
            severity: 'ERROR'
          }],
          warnings: []
        };
      }

      // Determine base unit for this dimension and convert to it
      const baseUnit = this.getBaseUnit(canonicalUnit);
      const unitConversion = this.getUnitConversion(rawInput.unit, baseUnit);
      
      let finalQuantity = quantity;
      let finalUnit = baseUnit;
      let conversionApplied = false;
      let conversionMultiplier = new Decimal(1);
      const convWarnings: NormalizationWarning[] = [];

      if (unitConversion && !unitConversion.multiplier.eq(1)) {
        finalQuantity = quantity.mul(unitConversion.multiplier);
        conversionApplied = true;
        conversionMultiplier = unitConversion.multiplier;
        convWarnings.push({
          code: 'UNIT_CONVERTED',
          message: `Unit converted from ${rawInput.unit} to ${baseUnit}`,
          field: 'unit'
        });
      } else if (canonicalUnit !== baseUnit) {
        // Unit was normalized but no conversion needed (same dimension)
        finalUnit = canonicalUnit;
      }

      return {
        success: true,
        errors: [],
        warnings: convWarnings,
        normalizedQuantity: finalQuantity,
        normalizedUnit: finalUnit,
        unitConversionApplied: conversionApplied,
        unitConversionMultiplier: conversionMultiplier
      };

    } catch (error: any) {
      return {
        success: false,
        errors: [{
          code: 'QUANTITY_NORMALIZATION_FAILED',
          message: error.message || 'Failed to normalize quantity and unit',
          field: 'quantity',
          severity: 'ERROR'
        }],
        warnings: []
      };
    }
  }

  private normalizeUnit(unit: string): string | null {
    const unitMap: Record<string, string> = {
      // Energy
      'kwh': 'kWh',
      'kwhs': 'kWh',
      'kwhr': 'kWh',
      'kwhs': 'kWh',
      'units': 'kWh',
      'unit': 'kWh',
      'mwh': 'MWh',
      'mwhs': 'MWh',
      'gwh': 'GWh',
      'wh': 'Wh',
      'watt hour': 'Wh',
      'watt hours': 'Wh',
      'kva': 'kVA',
      'kvar': 'kVAR',
      'kva h': 'kVAh',
      'kva h': 'kVAh',
      'kvarh': 'kVARh',
      
      // Volume
      'l': 'L',
      'litres': 'L',
      'liters': 'L',
      'ltr': 'L',
      'kl': 'kL',
      'kilolitre': 'kL',
      'kiloliter': 'kL',
      'ml': 'mL',
      'millilitre': 'mL',
      'milliliter': 'mL',
      'm3': 'm³',
      'm³': 'm³',
      'cubic meter': 'm³',
      'cubic metre': 'm³',
      'cu m': 'm³',
      'cum': 'm³',
      'scm': 'SCM',
      'nm3': 'Nm³',
      'nm³': 'Nm³',
      'drum': 'drum',
      'drums': 'drum',
      
      // Mass
      'kg': 'kg',
      'kilogram': 'kg',
      'kilograms': 'kg',
      'kgs': 'kg',
      't': 't',
      'tonne': 't',
      'tonnes': 't',
      'mt': 't',
      'metric ton': 't',
      'metric tons': 't',
      'lb': 'lb',
      'lbs': 'lb',
      'pound': 'lb',
      'pounds': 'lb',
      'cylinder': 'cylinder',
      'cylinders': 'cylinder',
      
      // Distance
      'km': 'km',
      'kilometer': 'km',
      'kilometre': 'km',
      'm': 'm',
      'meter': 'm',
      'metre': 'm',
      
      // Logistics
      'shipment': 'shipment',
      'shipments': 'shipment',
      'tkm': 'tkm',
      'tonne-km': 'tkm',
      'tonne-kilometer': 'tkm',
      'tonne-kilometre': 'tkm',
      'pkm': 'pkm',
      'passenger-km': 'pkm',
      'passenger-kilometer': 'pkm',
      'passenger-kilometre': 'pkm',
      
      // Time
      'hr': 'hr',
      'hour': 'hr',
      'hours': 'hr',
      'h': 'hr',
      
      // Emissions
      'tco2e': 'tCO2e',
      'tco2': 'tCO2e',
      'tonnes co2e': 'tCO2e',
      'kgco2e': 'kgCO2e',
      'kg co2e': 'kgCO2e',
      
      // Currency (for spend-based)
      'inr': 'INR',
      'rupee': 'INR',
      'rupees': 'INR',
      'usd': 'USD',
      'dollar': 'USD',
      'dollars': 'USD',
    };

    const normalized = unitMap[unit.toLowerCase()];
    return normalized || null;
  }

  private getBaseUnit(canonicalUnit: string): string {
    // Map each canonical unit to its BASE unit for normalization
    const baseUnitMap: Record<string, string> = {
      // Energy -> kWh
      'kWh': 'kWh',
      'MWh': 'kWh',
      'GWh': 'kWh',
      'Wh': 'kWh',
      'kVA': 'kVA',
      'kVAR': 'kVAR',
      'kVAh': 'kVAh',
      'kVARh': 'kVARh',
      
      // Volume -> L
      'L': 'L',
      'kL': 'L',
      'mL': 'L',
      'm³': 'L',
      'SCM': 'SCM',
      'Nm³': 'Nm³',
      'drum': 'L',
      
      // Mass -> kg
      'kg': 'kg',
      't': 'kg',
      'lb': 'kg',
      'cylinder': 'kg',
      
      // Distance -> km
      'km': 'km',
      'm': 'km',
      
      // Logistics -> shipment
      'shipment': 'shipment',
      
      // Time -> hr
      'hr': 'hr',
      
      // Emissions -> tCO2e
      'tCO2e': 'tCO2e',
      'kgCO2e': 'kgCO2e',
      
      // Currency -> INR
      'INR': 'INR',
      'USD': 'USD',
    };
    
    return baseUnitMap[canonicalUnit] || canonicalUnit;
  }

  private getUnitConversion(fromUnit: string, toUnit: string): { multiplier: Decimal } | null {
    const from = this.normalizeUnit(fromUnit);
    const to = this.normalizeUnit(toUnit);
    
    if (!from || !to || from === to) {
      return { multiplier: new Decimal(1) };
    }

    // Energy conversions
    const energyUnits: Record<string, Decimal> = {
      'kWh': new Decimal(1),
      'MWh': new Decimal(1000),
      'GWh': new Decimal(1000000),
      'Wh': new Decimal(0.001),
      'kVA': new Decimal(1),
      'kVAR': new Decimal(1),
      'kVAh': new Decimal(1),
      'kVARh': new Decimal(1),
    };

    // Volume conversions
    const volumeUnits: Record<string, Decimal> = {
      'L': new Decimal(1),
      'kL': new Decimal(1000),
      'mL': new Decimal(0.001),
      'm³': new Decimal(1000),
      'SCM': new Decimal(1),
      'Nm³': new Decimal(1),
      'drum': new Decimal(200), // 200 L per drum
    };

    // Mass conversions
    const massUnits: Record<string, Decimal> = {
      'kg': new Decimal(1),
      't': new Decimal(1000),
      'lb': new Decimal(0.453592),
      'cylinder': new Decimal(19), // 19 kg per LPG cylinder
    };

    // Distance
    const distanceUnits: Record<string, Decimal> = {
      'km': new Decimal(1),
      'm': new Decimal(0.001),
      'tkm': new Decimal(1),
      'pkm': new Decimal(1),
    };

    const allUnits = { ...energyUnits, ...volumeUnits, ...massUnits, ...distanceUnits };
    
    if (allUnits[from] && allUnits[to]) {
      return { multiplier: allUnits[from].div(allUnits[to]) };
    }

    return null;
  }

  // ============================================================
  // DATE NORMALIZATION
  // ============================================================

  private normalizeDate(rawInput: RawActivityInput): {
    success: boolean;
    errors: NormalizationError[];
    warnings: NormalizationWarning[];
    normalizedDate?: string;
  } {
    const errors: NormalizationError[] = [];
    const warnings: NormalizationWarning[] = [];

    try {
      const dateStr = rawInput.date.trim();
      let normalizedDate: string | null = null;

      // Try various date formats
      const formats = [
        // YYYY-MM-DD
        /^(\d{4})-(\d{2})-(\d{2})$/, // YYYY-MM-DD
        // DD/MM/YYYY or DD-MM-YYYY or MM/DD/YYYY or MM-DD-YYYY (handled by single regex with disambiguation logic)
        /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/,
        // DD MMM YYYY
        /^(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{4})$/i,
        // MMM DD, YYYY
        /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})[\s,]*(\d{4})$/i,
        // MMM YYYY
        /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{4})$/i,
        // YYYY only
        /^(\d{4})$/,
      ];

      for (let fmtIndex = 0; fmtIndex < formats.length; fmtIndex++) {
        const fmt = formats[fmtIndex];
        const match = dateStr.match(fmt);
        if (match) {
          if (fmtIndex === 0) {
            // YYYY-MM-DD
            const year = parseInt(match[1], 10);
            const month = parseInt(match[2], 10);
            const day = parseInt(match[3], 10);
            if (year >= 1900 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
              normalizedDate = `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
            }
          } else if (fmtIndex === 1) {
            // DD/MM/YYYY, DD-MM-YYYY, MM/DD/YYYY, or MM-DD-YYYY
            // Disambiguate: if first number > 12, it's DD/MM; if first <= 12 and second > 12, it's MM/DD; if both <= 12, default to DD/MM
            const first = parseInt(match[1], 10);
            const second = parseInt(match[2], 10);
            const year = parseInt(match[3], 10);
            let day: number, month: number;
            
            if (first > 12) {
              // First number > 12, must be day (DD/MM)
              day = first;
              month = second;
            } else if (first <= 12 && second > 12) {
              // First <= 12, second > 12, must be MM/DD
              month = first;
              day = second;
            } else {
              // Both <= 12, ambiguous - default to DD/MM convention
              day = first;
              month = second;
            }
            
            if (day >= 1 && day <= 31 && month >= 1 && month <= 12 && year >= 1900 && year <= 2100) {
              normalizedDate = `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
            }
          } else if (fmtIndex === 2) {
            // DD MMM YYYY
            const day = parseInt(match[1], 10);
            const monthStr = match[2].toLowerCase().substring(0, 3);
            const year = parseInt(match[3], 10);
            const months = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
            const month = months[monthStr as keyof typeof months];
            if (month && day >= 1 && day <= 31) {
              normalizedDate = `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
            }
          } else if (fmtIndex === 3) {
            // MMM DD, YYYY (index 3)
            const monthStr = match[1].toLowerCase().substring(0, 3);
            const day = parseInt(match[2], 10);
            const year = parseInt(match[3], 10);
            const months = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
            const month = months[monthStr as keyof typeof months];
            if (month && day >= 1 && day <= 31) {
              normalizedDate = `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
            }
          } else if (fmtIndex === 4) {
            // MMM YYYY
            const monthStr = match[1].toLowerCase().substring(0, 3);
            const year = parseInt(match[2], 10);
            const months = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
            const month = months[monthStr as keyof typeof months];
            if (month) {
              normalizedDate = `${year}-${month.toString().padStart(2, '0')}-01`;
            }
          } else if (fmtIndex === 5) {
            // YYYY only
            const year = parseInt(match[1], 10);
            if (year >= 1900 && year <= 2100) {
              normalizedDate = `${year}-01-01`;
            }
          }
          break;
        }
      }

      if (!normalizedDate) {
        return {
          success: false,
          errors: [{
            code: 'INVALID_DATE',
            message: `Invalid date format: ${rawInput.date}`,
            field: 'date',
            severity: 'ERROR'
          }],
          warnings: []
        };
      }

      // Check if date is in future
      const normalizedDateObj = new Date(normalizedDate);
      if (normalizedDateObj > new Date()) {
        warnings.push({
          code: 'FUTURE_DATE',
          message: `Activity date is in the future: ${normalizedDate}`,
          field: 'date'
        });
      }

      return {
        success: true,
        errors: [],
        warnings,
        normalizedDate
      };

    } catch (error: any) {
      return {
        success: false,
        errors: [{
          code: 'INVALID_DATE',
          message: error.message || 'Invalid date',
          field: 'date',
          severity: 'ERROR'
        }],
        warnings: []
      };
    }
  }

  // ============================================================
  // SCOPE AND CATEGORY NORMALIZATION
  // ============================================================

  private normalizeScopeAndCategory(rawInput: RawActivityInput): {
    success: boolean;
    errors: NormalizationError[];
    warnings: NormalizationWarning[];
    scope?: 1 | 2 | 3;
    category?: string;
    ghgpCategoryCode?: string;
  } {
    const errors: NormalizationError[] = [];
    const warnings: NormalizationWarning[] = [];

    // Determine scope from activity type or explicit scope
    let scope = rawInput.scope;
    let category = rawInput.category;
    let ghgpCategoryCode = '';

    // Classify activity type first (needed for scope/category inference)
    const activityClassification = this.classifyActivity(rawInput);
    const activityType = activityClassification.matchedType;

if (!scope) {
      // Infer from activity type
      const scopeMap: Record<string, 1 | 2 | 3> = {
        // Scope 1
        'DIESEL_COMBUSTION': 1,
        'PETROL_COMBUSTION': 1,
        'NATURAL_GAS_COMBUSTION': 1,
        'LPG_COMBUSTION': 1,
        'FUEL_OIL_COMBUSTION': 1,
        'COAL_COMBUSTION': 1,
        'BIOMASS_COMBUSTION': 1,
        'DIESEL_MOBILE': 1,
        'PETROL_MOBILE': 1,
        'CNG_MOBILE': 1,
        'AVIATION_FUEL': 1,
        'MARINE_FUEL': 1,
        'REFRIGERANT_R22': 1,
        'REFRIGERANT_R410A': 1,
        'REFRIGERANT_R32': 1,
        'REFRIGERANT_R134A': 1,
        'SF6_LEAKAGE': 1,
        'CEMENT_PRODUCTION': 1,
        'STEEL_PRODUCTION': 1,
        // Scope 2
        'GRID_ELECTRICITY': 2,
        'GRID_ELECTRICITY_RENEWABLE': 2,
        'CAPTIVE_ELECTRICITY': 2,
        'PURCHASED_STEAM': 2,
        'PURCHASED_HEAT': 2,
        'PURCHASED_COOLING': 2,
        // Scope 3
        'PURCHASED_GOODS_SERVICES': 3,
        'CAPITAL_GOODS': 3,
        'FUEL_ENERGY_UPSTREAM': 3,
        'UPSTREAM_TRANSPORT': 3,
        'WASTE_OPERATIONS': 3,
        'BUSINESS_TRAVEL': 3,
        'EMPLOYEE_COMMUTING': 3,
        'UPSTREAM_LEASED_ASSETS': 3,
        'DOWNSTREAM_TRANSPORT': 3,
        'PROCESSING_SOLD_PRODUCTS': 3,
        'USE_OF_SOLD_PRODUCTS': 3,
        'END_OF_LIFE_TREATMENT': 3,
        'DOWNSTREAM_LEASED_ASSETS': 3,
        'FRANCHISES': 3,
        'INVESTMENTS': 3,
      };

      scope = scopeMap[activityType] || 1;

      if (!rawInput.scope) {
        warnings.push({
          code: 'SCOPE_INFERRED',
          message: `Scope inferred as ${scope} from activity type`,
          field: 'scope'
        });
      }
    }

    if (!category) {
      const categoryMap: Record<string, string> = {
        'DIESEL_COMBUSTION': 'Stationary Combustion',
        'PETROL_COMBUSTION': 'Stationary Combustion',
        'NATURAL_GAS_COMBUSTION': 'Stationary Combustion',
        'LPG_COMBUSTION': 'Stationary Combustion',
        'FUEL_OIL_COMBUSTION': 1,
        'COAL_COMBUSTION': 'Stationary Combustion',
        'BIOMASS_COMBUSTION': 'Stationary Combustion',
        'DIESEL_MOBILE': 'Mobile Combustion',
        'PETROL_MOBILE': 'Mobile Combustion',
        'CNG_MOBILE': 'Mobile Combustion',
        'AVIATION_FUEL': 'Mobile Combustion',
        'MARINE_FUEL': 'Mobile Combustion',
        'GRID_ELECTRICITY': 'Purchased Electricity',
        'GRID_ELECTRICITY_RENEWABLE': 'Purchased Electricity',
        'CAPTIVE_ELECTRICITY': 'Purchased Electricity',
        'PURCHASED_STEAM': 'Purchased Heat',
        'PURCHASED_HEAT': 'Purchased Heat',
        'PURCHASED_COOLING': 'Purchased Cooling',
        'PURCHASED_GOODS_SERVICES': 'Category 1',
        'CAPITAL_GOODS': 'Category 2',
        'FUEL_ENERGY_UPSTREAM': 'Category 3',
        'UPSTREAM_TRANSPORT': 'Category 4',
        'WASTE_OPERATIONS': 'Category 5',
        'BUSINESS_TRAVEL': 'Category 6',
        'EMPLOYEE_COMMUTING': 'Category 7',
        'UPSTREAM_LEASED_ASSETS': 'Category 8',
        'DOWNSTREAM_TRANSPORT': 'Category 9',
        'PROCESSING_SOLD_PRODUCTS': 'Category 10',
        'USE_OF_SOLD_PRODUCTS': 'Category 11',
        'END_OF_LIFE_TREATMENT': 'Category 12',
        'DOWNSTREAM_LEASED_ASSETS': 'Category 13',
        'FRANCHISES': 'Category 14',
        'INVESTMENTS': 'Category 15',
      };

      category = categoryMap[activityType] || 'Unknown';
    }

    return {
      success: true,
      errors: [],
      warnings: [],
      scope: scope as 1 | 2 | 3,
      category,
      ghgpCategoryCode: ''
    };
  }

  // ============================================================
  // GEOGRAPHY RESOLUTION
  // ============================================================

  private resolveGeography(rawInput: RawActivityInput): {
    geography?: string;
    region?: string;
    sector?: string;
  } {
    // Use explicit values if provided
    if (rawInput.geography) return { geography: rawInput.geography };
    if (rawInput.region) return { region: rawInput.region };
    if (rawInput.sector) return { sector: rawInput.sector };

    // Try to infer from facility/asset/location references
    // This would typically query a facility registry
    return {};
  }

  // ============================================================
  // FACTOR RESOLUTION PREPARATION
  // ============================================================

  private async resolveFactor(rawInput: RawActivityInput): Promise<{
    factorResolution: any | null;
    confidence: number;
  }> {
    // This prepares factor resolution parameters for the FactorResolutionService
    // The actual resolution happens in the CalculationEngine
    return {
      factorResolution: null,
      confidence: 0.5
    };
  }

  // ============================================================
  // BUILD NORMALIZED ACTIVITY
  // ============================================================

  private buildNormalizedActivity(rawInput: RawActivityInput): NormalizedActivity {
    const activityClassification = this.classifyActivity(rawInput);
    const scopeCategory = this.normalizeScopeAndCategory(rawInput);
    const quantityResult = this.normalizeQuantityAndUnit(rawInput);
    const dateResult = this.normalizeDate(rawInput);

    return {
      activityType: activityClassification.matchedType || 'UNKNOWN_ACTIVITY',
      normalizedQuantity: quantityResult.success ? quantityResult.normalizedQuantity! : new Decimal(0),
      normalizedUnit: quantityResult.success ? quantityResult.normalizedUnit! : '',
      originalQuantity: new Decimal(String(rawInput.quantity).replace(/,/g, '')),
      originalUnit: rawInput.unit,
      activityDate: dateResult.normalizedDate || '',
      scope: scopeCategory.scope || 1,
      ghgpCategoryCode: '',
      ghgpCategory: scopeCategory.category || '',
      ghgGas: 'CO2',
      methodologyId: rawInput.methodologyId || 'GHG_PROTOCOL_CORPORATE',
      methodologyVersion: rawInput.methodologyVersion || '2015',
      qualityTier: rawInput.qualityTier || 'ESTIMATED',
      factorResolution: null,
      facilityId: rawInput.facilityId,
      assetId: rawInput.assetId,
      emissionSourceId: rawInput.emissionSourceId,
      buId: rawInput.buId,
      periodId: rawInput.periodId,
      qualityTier: rawInput.qualityTier || 'ESTIMATED',
      geography: rawInput.geography,
      sector: rawInput.sector,
      calculationMethod: rawInput.calculationMethod || 'ACTIVITY_FACTOR',
      formulaId: rawInput.formulaId || 'ACTIVITY_FACTOR_V1',
      formulaVersion: rawInput.formulaVersion || '1.0.0',
      metadata: rawInput.metadata
    };
  }

  private validateCompleteness(activity: NormalizedActivity): NormalizationError[] {
    const errors: NormalizationError[] = [];

    if (!activity.activityType || activity.activityType === 'UNKNOWN_ACTIVITY') {
      errors.push({
        code: 'UNKNOWN_ACTIVITY',
        message: 'Activity type could not be determined',
        field: 'activity',
        severity: 'ERROR'
      });
    }

    if (!activity.normalizedQuantity || activity.normalizedQuantity.isZero()) {
      errors.push({
        code: 'MISSING_QUANTITY',
        message: 'Normalized quantity is required',
        field: 'quantity',
        severity: 'ERROR'
      });
    }

    if (!activity.normalizedUnit) {
      errors.push({
        code: 'MISSING_UNIT',
        message: 'Normalized unit is required',
        field: 'unit',
        severity: 'ERROR'
      });
    }

    if (!activity.activityDate) {
      errors.push({
        code: 'MISSING_DATE',
        message: 'Activity date is required',
        field: 'date',
        severity: 'ERROR'
      });
    }

    return errors;
  }

  // ============================================================
  // HELPER METHODS
  // ============================================================

  private createErrorResult(errors: NormalizationError[], warnings: NormalizationWarning[]): NormalizationResult {
    return {
      success: false,
      errors,
      warnings,
      inputHash: '',
      provenance: this.createEmptyProvenance()
    };
  }

  private createEmptyProvenance() {
    return {
      sourceActivity: '',
      sourceQuantity: new Decimal(0),
      sourceUnit: '',
      unitConversionApplied: false,
      activityClassification: {
        matchedType: '',
        confidence: 0,
        alternatives: []
      },
      unitConversion: null,
      factorResolution: null,
      unitConversionApplied: false,
      quantityNormalized: false,
      dateNormalized: false,
      scopeInferred: false,
      categoryInferred: false,
      qualityTierAssigned: false
    };
  }

  private buildProvenance(rawInput: RawActivityInput) {
    return {
      sourceActivity: rawInput.activity,
      sourceQuantity: rawInput.quantity ? new Decimal(String(rawInput.quantity)) : new Decimal(0),
      sourceUnit: rawInput.unit || '',
      unitConversionApplied: false,
      activityClassification: {
        matchedType: '',
        confidence: 0,
        alternatives: []
      }
    };
  }

  private buildProvenanceObject(rawInput: RawActivityInput) {
    return {
      sourceActivity: rawInput.activity,
      sourceQuantity: rawInput.quantity ? new Decimal(String(rawInput.quantity)) : new Decimal(0),
      sourceUnit: rawInput.unit || '',
      unitConversionApplied: false,
      activityClassification: {
        matchedType: '',
        confidence: 0,
        alternatives: []
      },
      unitConversion: null,
      factorResolution: null,
      calculatedAt: new Date().toISOString()
    };
  }

  private computeInputHash(rawInput: RawActivityInput): string {
    const crypto = require('crypto');
    const data = JSON.stringify({
      activity: rawInput.activity,
      quantity: rawInput.quantity,
      unit: rawInput.unit,
      date: rawInput.date,
      scope: rawInput.scope,
      category: rawInput.category
    });
    return require('crypto').createHash('sha256').update(data).digest('hex').substring(0, 16);
  }
}

// Export singleton instance
export const activityNormalizationEngine = new ActivityNormalizationEngine();

// Re-export types for convenience
export type {
  RawActivityInput,
  NormalizedActivity,
  NormalizationResult,
  NormalizationError,
  NormalizationWarning,
  FactorResolutionResult,
  NormalizedActivity
};