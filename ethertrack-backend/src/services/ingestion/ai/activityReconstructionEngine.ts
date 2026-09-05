import {
  AIExtractedActivity,
  ReconstructedActivity,
  ExtractedField,
  FieldDerivation,
  AIExtractionContext,
  ExtractionMethod,
} from './types';

const UNIT_CONVERSIONS: Record<string, { to: string; factor: number }[]> = {
  l: [{ to: 'kl', factor: 0.001 }, { to: 'ml', factor: 1000 }],
  kl: [{ to: 'l', factor: 1000 }],
  kg: [{ to: 't', factor: 0.001 }],
  t: [{ to: 'kg', factor: 1000 }],
  kwh: [{ to: 'mwh', factor: 0.001 }, { to: 'gwh', factor: 0.000001 }],
  mwh: [{ to: 'kwh', factor: 1000 }, { to: 'gwh', factor: 0.001 }],
  gwh: [{ to: 'mwh', factor: 1000 }],
  m3: [{ to: 'l', factor: 1000 }, { to: 'kl', factor: 1 }],
  km: [{ to: 'm', factor: 1000 }],
  m: [{ to: 'km', factor: 0.001 }],
};

const DENSITY_LOOKUP: Record<string, number> = {
  diesel: 0.84, // kg/L
  petrol: 0.74,
  gasoline: 0.74,
  lpg: 0.51, // kg/L (approx)
  cng: 0.717, // kg/m3 at STP
  'natural gas': 0.717,
  'fuel oil': 0.95,
  'furnace oil': 0.95,
  kerosene: 0.81,
  water: 1.0,
  ethanol: 0.789,
};

const CALORIFIC_VALUES: Record<string, number> = {
  diesel: 43.1, // MJ/kg
  petrol: 44.0,
  gasoline: 44.0,
  lpg: 46.1,
  cng: 48.0,
  'natural gas': 48.0,
  'fuel oil': 40.2,
  'furnace oil': 40.2,
  kerosene: 43.1,
  coal: 24.0,
  biomass: 18.0,
};

interface DerivationRule {
  name: string;
  description: string;
  requiredFields: string[];
  derive: (activity: ReconstructedActivity) => FieldDerivation | null;
  confidence: number;
}

const DERIVATION_RULES: DerivationRule[] = [
  {
    name: 'mass_from_volume_density',
    description: 'Derive mass (kg) from volume (L) using density',
    requiredFields: ['quantity', 'unit', 'activityType'],
    derive: (activity) => {
      const qty = activity.fields.quantity?.value as number;
      const unit = activity.fields.unit?.value as string;
      const activityType = activity.fields.activityType?.value as string;

      if (!qty || !unit || !activityType) return null;

      const normalizedUnit = unit.toLowerCase();
      const activityLower = activityType.toLowerCase();

      let density = 0;
      for (const [fuel, d] of Object.entries(DENSITY_LOOKUP)) {
        if (activityLower.includes(fuel)) {
          density = d;
          break;
        }
      }

      if (!density) return null;

      let volumeInLitres = qty;
      if (normalizedUnit === 'kl') volumeInLitres = qty * 1000;
      else if (normalizedUnit === 'ml') volumeInLitres = qty / 1000;
      else if (normalizedUnit === 'm3') volumeInLitres = qty * 1000;
      else if (normalizedUnit !== 'l') return null; // Can't convert unknown units

      const massKg = volumeInLitres * density;

      return {
        fieldName: 'mass_kg',
        derivedFrom: ['quantity', 'unit', 'activityType'],
        formula: `${volumeInLitres} L × ${density} kg/L = ${massKg.toFixed(2)} kg`,
        confidence: 0.85,
      };
    },
    confidence: 0.85,
  },
  {
    name: 'volume_from_mass_density',
    description: 'Derive volume (L) from mass (kg) using density',
    requiredFields: ['quantity', 'unit', 'activityType'],
    derive: (activity) => {
      const qty = activity.fields.quantity?.value as number;
      const unit = activity.fields.unit?.value as string;
      const activityType = activity.fields.activityType?.value as string;

      if (!qty || !unit || !activityType) return null;

      const normalizedUnit = unit.toLowerCase();
      const activityLower = activityType.toLowerCase();

      let density = 0;
      for (const [fuel, d] of Object.entries(DENSITY_LOOKUP)) {
        if (activityLower.includes(fuel)) {
          density = d;
          break;
        }
      }

      if (!density) return null;

      if (normalizedUnit !== 'kg' && normalizedUnit !== 't') return null;

      let massKg = qty;
      if (normalizedUnit === 't') massKg = qty * 1000;

      const volumeLitres = massKg / density;

      return {
        fieldName: 'volume_l',
        derivedFrom: ['quantity', 'unit', 'activityType'],
        formula: `${massKg} kg ÷ ${density} kg/L = ${volumeLitres.toFixed(2)} L`,
        confidence: 0.85,
      };
    },
    confidence: 0.85,
  },
  {
    name: 'energy_from_mass_calorific',
    description: 'Derive energy (MWh) from mass using calorific value',
    requiredFields: ['quantity', 'unit', 'activityType'],
    derive: (activity) => {
      const qty = activity.fields.quantity?.value as number;
      const unit = activity.fields.unit?.value as string;
      const activityType = activity.fields.activityType?.value as string;

      if (!qty || !unit || !activityType) return null;

      const normalizedUnit = unit.toLowerCase();
      const activityLower = activityType.toLowerCase();

      let calorific = 0;
      for (const [fuel, cv] of Object.entries(CALORIFIC_VALUES)) {
        if (activityLower.includes(fuel)) {
          calorific = cv;
          break;
        }
      }

      if (!calorific) return null;

      let massKg = qty;
      if (normalizedUnit === 't') massKg = qty * 1000;
      else if (normalizedUnit !== 'kg') return null;

      const energyMJ = massKg * calorific;
      const energyMWh = energyMJ / 3600;

      return {
        fieldName: 'energy_mwh',
        derivedFrom: ['quantity', 'unit', 'activityType'],
        formula: `${massKg} kg × ${calorific} MJ/kg = ${energyMJ.toFixed(2)} MJ = ${energyMWh.toFixed(4)} MWh`,
        confidence: 0.8,
      };
    },
    confidence: 0.8,
  },
  {
    name: 'date_from_period',
    description: 'Derive activity date from billing period',
    requiredFields: [],
    derive: (activity) => {
      // Look for period in metadata or context
      return null;
    },
    confidence: 0,
  },
  {
    name: 'unit_conversion',
    description: 'Convert between compatible units',
    requiredFields: ['quantity', 'unit'],
    derive: (activity) => {
      const qty = activity.fields.quantity?.value as number;
      const unit = activity.fields.unit?.value as string;

      if (!qty || !unit) return null;

      const normalizedUnit = unit.toLowerCase();
      const conversions = UNIT_CONVERSIONS[normalizedUnit];

      if (!conversions || conversions.length === 0) return null;

      // Return the most common conversion
      const primary = conversions[0];
      const converted = qty * primary.factor;

      return {
        fieldName: `converted_${primary.to}`,
        derivedFrom: ['quantity', 'unit'],
        formula: `${qty} ${unit} × ${primary.factor} = ${converted.toFixed(4)} ${primary.to}`,
        confidence: 0.95,
      };
    },
    confidence: 0.95,
  },
];

export async function reconstructActivities(
  activities: AIExtractedActivity[],
  context: AIExtractionContext
): Promise<AIExtractedActivity[]> {
  const reconstructed: AIExtractedActivity[] = [];

  for (const activity of activities) {
    const recon = await reconstructActivity(activity, context);
    reconstructed.push(recon);
  }

  return reconstructed;
}

async function reconstructActivity(
  activity: AIExtractedActivity,
  context: AIExtractionContext
): Promise<AIExtractedActivity> {
  const reconstructed = activity.reconstructedActivity;
  const derivations: FieldDerivation[] = [];

  // Apply derivation rules
  for (const rule of DERIVATION_RULES) {
    if (rule.confidence === 0) continue;

    const hasRequired = rule.requiredFields.every(field =>
      reconstructed.fields[field as keyof typeof reconstructed.fields]
    );

    if (hasRequired) {
      const derivation = rule.derive(reconstructed);
      if (derivation) {
        derivations.push(derivation);
      }
    }
  }

  // Try to infer missing fields from context
  await inferMissingFields(reconstructed, context);

  // Update completeness
  reconstructed.completenessScore = calculateCompleteness(reconstructed);
  reconstructed.missingRequiredFields = getMissingFields(reconstructed);
  reconstructed.derivations = derivations;
  reconstructed.readyForCalculation = reconstructed.missingRequiredFields.length === 0 &&
    !!reconstructed.fields.quantity && !!reconstructed.fields.unit &&
    !!reconstructed.fields.activityType;

  // Update activity with reconstructed data
  return {
    ...activity,
    reconstructedActivity: reconstructed,
  };
}

async function inferMissingFields(
  reconstructed: ReconstructedActivity,
  context: AIExtractionContext
): Promise<void> {
  // Infer activityDate from reporting period
  if (!reconstructed.fields.activityDate && context.reportingPeriod) {
    reconstructed.fields.activityDate = {
      value: context.reportingPeriod.endDate,
      confidence: 0.6,
      source: {
        rawText: `Reporting period: ${context.reportingPeriod.startDate} to ${context.reportingPeriod.endDate}`,
        extractionMethod: 'DERIVED',
      },
      extractionMethod: 'DERIVED',
      normalized: true,
      normalizationDetails: 'Derived from reporting period end date',
    };
  }

  // Infer scope from activity type
  if (!reconstructed.fields.scope && reconstructed.fields.activityType) {
    const activityType = String(reconstructed.fields.activityType.value).toLowerCase();
    const scope = inferScopeFromActivityType(activityType);
    if (scope) {
      reconstructed.fields.scope = {
        value: scope,
        confidence: 0.7,
        source: { rawText: activityType, extractionMethod: 'DERIVED' },
        extractionMethod: 'DERIVED',
        normalized: true,
        normalizationDetails: `Inferred scope from activity type: ${activityType}`,
      };
    }
  }

  // Infer geography from context
  if (!reconstructed.fields.geography && context.facilityRegistry) {
    // Could map facility to geography
  }

  // Infer quality tier from context
  if (!reconstructed.fields.qualityTier) {
    reconstructed.fields.qualityTier = {
      value: 'ESTIMATED',
      confidence: 0.5,
      source: { rawText: 'Default quality tier', extractionMethod: 'DERIVED' },
      extractionMethod: 'DERIVED',
      normalized: true,
      normalizationDetails: 'Default quality tier for extracted data',
    };
  }

  // Apply organization-specific defaults
  if (context.defaultMethodology && !reconstructed.fields.methodologyId) {
    reconstructed.fields.methodologyId = {
      value: context.defaultMethodology,
      confidence: 0.8,
      source: { extractionMethod: 'DERIVED' },
      extractionMethod: 'DERIVED',
      normalized: true,
    };
  }

  if (context.defaultQualityTier && !reconstructed.fields.qualityTier) {
    reconstructed.fields.qualityTier = {
      value: context.defaultQualityTier,
      confidence: 0.8,
      source: { extractionMethod: 'DERIVED' },
      extractionMethod: 'DERIVED',
      normalized: true,
    };
  }
}

function inferScopeFromActivityType(activityType: string): 1 | 2 | 3 | null {
  const type = activityType.toLowerCase();

  // Scope 1: Direct emissions
  if (type.includes('combustion') || type.includes('fuel') || type.includes('refrigerant') ||
    type.includes('process') || type.includes('fugitive')) {
    return 1;
  }

  // Scope 2: Indirect energy
  if (type.includes('electricity') || type.includes('steam') || type.includes('heat') ||
    type.includes('cooling')) {
    return 2;
  }

  // Scope 3: Value chain
  if (type.includes('freight') || type.includes('travel') || type.includes('waste') ||
    type.includes('purchased') || type.includes('capital') || type.includes('investment')) {
    return 3;
  }

  return null;
}

function calculateCompleteness(reconstructed: ReconstructedActivity): number {
  const allFields = Object.keys(reconstructed.fields);
  if (allFields.length === 0) return 0;

  let present = 0;
  for (const field of allFields) {
    if (reconstructed.fields[field as keyof typeof reconstructed.fields]) {
      present++;
    }
  }
  return present / allFields.length;
}

function getMissingFields(reconstructed: ReconstructedActivity): string[] {
  const requiredFields = ['activityType', 'quantity', 'unit', 'activityDate'];
  return requiredFields.filter(field => !reconstructed.fields[field as keyof typeof reconstructed.fields]);
}

export function getDerivationRules(): DerivationRule[] {
  return [...DERIVATION_RULES];
}

export function addDerivationRule(rule: DerivationRule): void {
  DERIVATION_RULES.push(rule);
}

export function removeDerivationRule(name: string): boolean {
  const index = DERIVATION_RULES.findIndex(r => r.name === name);
  if (index >= 0) {
    DERIVATION_RULES.splice(index, 1);
    return true;
  }
  return false;
}

export function convertUnit(
  quantity: number,
  fromUnit: string,
  toUnit: string
): { converted: number; confidence: number } | null {
  const from = fromUnit.toLowerCase();
  const to = toUnit.toLowerCase();

  if (from === to) return { converted: quantity, confidence: 1.0 };

  const conversions = UNIT_CONVERSIONS[from];
  if (!conversions) return null;

  for (const conv of conversions) {
    if (conv.to === to) {
      return { converted: quantity * conv.factor, confidence: 0.95 };
    }
  }

  // Try reverse conversion
  const reverseConversions = UNIT_CONVERSIONS[to];
  if (reverseConversions) {
    for (const conv of reverseConversions) {
      if (conv.to === from) {
        return { converted: quantity / conv.factor, confidence: 0.95 };
      }
    }
  }

  return null;
}

export function getUnitGroup(unit: string): string | null {
  const normalized = unit.toLowerCase();

  if (['kwh', 'mwh', 'gwh', 'kw', 'kva', 'kvar', 'kva h', 'kvarh', 'mj', 'gj'].includes(normalized)) {
    return 'energy';
  }
  if (['l', 'kl', 'ml', 'm3', 'scm', 'nm3', 'cu m', 'cum'].includes(normalized)) {
    return 'volume';
  }
  if (['kg', 't', 'mt', 'lb', 'g', 'tonne'].includes(normalized)) {
    return 'mass';
  }
  if (['km', 'm', 'cm', 'mm', 'mi', 'ft', 'yd'].includes(normalized)) {
    return 'distance';
  }
  if (['hr', 'h', 'day', 'month', 'year', 'min', 'sec'].includes(normalized)) {
    return 'time';
  }
  if (['tco2e', 'kgco2e', 'tonnes co2e', 'kg co2e'].includes(normalized)) {
    return 'emissions';
  }

  return null;
}

export function areUnitsCompatible(unit1: string, unit2: string): boolean {
  return getUnitGroup(unit1) === getUnitGroup(unit2) && getUnitGroup(unit1) !== null;
}