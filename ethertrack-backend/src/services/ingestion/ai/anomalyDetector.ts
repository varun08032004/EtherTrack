import {
  AIExtractedActivity,
  AIExtractionWarning,
  AnomalyType,
  AIExtractionContext,
} from './types';
import { validateActivityScopeCategory } from './activityClassifier';

interface AnomalyRule {
  name: string;
  type: AnomalyType;
  severity: 'INFO' | 'WARNING' | 'ERROR' | 'CRITICAL';
  check: (activity: AIExtractedActivity, context?: AIExtractionContext) => AnomalyResult | null;
}

interface AnomalyResult {
  detected: boolean;
  message: string;
  field?: string;
  rawValue?: unknown;
  suggestedResolution?: string;
}

const QUANTITY_THRESHOLDS: Record<string, { min: number; max: number; unit: string }> = {
  'GRID_ELECTRICITY': { min: 1, max: 10000000, unit: 'kwh' },
  'DIESEL_COMBUSTION': { min: 1, max: 500000, unit: 'l' },
  'PETROL_COMBUSTION': { min: 1, max: 100000, unit: 'l' },
  'NATURAL_GAS_COMBUSTION': { min: 1, max: 1000000, unit: 'scm' },
  'LPG_COMBUSTION': { min: 1, max: 100000, unit: 'kg' },
  'FUEL_OIL_COMBUSTION': { min: 1, max: 1000000, unit: 'l' },
  'COAL_COMBUSTION': { min: 1, max: 10000000, unit: 'kg' },
  'BIOMASS_COMBUSTION': { min: 1, max: 10000000, unit: 'kg' },
  'DIESEL_MOBILE': { min: 1, max: 100000, unit: 'l' },
  'PETROL_MOBILE': { min: 1, max: 50000, unit: 'l' },
  'CNG_MOBILE': { min: 1, max: 50000, unit: 'kg' },
  'AVIATION_FUEL': { min: 1, max: 1000000, unit: 'l' },
  'MARINE_FUEL': { min: 1, max: 10000000, unit: 't' },
  'GRID_ELECTRICITY_RENEWABLE': { min: 1, max: 10000000, unit: 'kwh' },
  'CAPTIVE_ELECTRICITY': { min: 1, max: 10000000, unit: 'kwh' },
  'PURCHASED_STEAM': { min: 1, max: 100000, unit: 't' },
  'PURCHASED_HEAT': { min: 1, max: 100000, unit: 'mwh' },
  'PURCHASED_COOLING': { min: 1, max: 100000, unit: 'tr' },
  'REFRIGERANT_R22': { min: 0.1, max: 5000, unit: 'kg' },
  'REFRIGERANT_R410A': { min: 0.1, max: 5000, unit: 'kg' },
  'REFRIGERANT_R32': { min: 0.1, max: 5000, unit: 'kg' },
  'REFRIGERANT_R134A': { min: 0.1, max: 5000, unit: 'kg' },
  'SF6_LEAKAGE': { min: 0.01, max: 1000, unit: 'kg' },
  'CEMENT_PRODUCTION': { min: 1, max: 10000000, unit: 't' },
  'STEEL_PRODUCTION': { min: 1, max: 10000000, unit: 't' },
  'ROAD_FREIGHT': { min: 1, max: 10000000, unit: 't' },
  'WASTE_DISPOSAL': { min: 1, max: 100000, unit: 't' },
  'WATER_SUPPLY': { min: 1, max: 1000000, unit: 'm3' },
  'REFRIGERANT_LEAKAGE': { min: 0.1, max: 5000, unit: 'kg' },
};

const UNIT_COMPATIBILITY: Record<string, string[]> = {
  'GRID_ELECTRICITY': ['kwh', 'mwh', 'gwh', 'units'],
  'DIESEL_COMBUSTION': ['l', 'kl', 'litres'],
  'PETROL_COMBUSTION': ['l', 'kl', 'litres'],
  'NATURAL_GAS_COMBUSTION': ['scm', 'nm3', 'm3', 'kg'],
  'LPG_COMBUSTION': ['kg', 't', 'cylinder'],
  'FUEL_OIL_COMBUSTION': ['l', 'kl', 'mt', 't'],
  'COAL_COMBUSTION': ['kg', 't', 'mt'],
  'BIOMASS_COMBUSTION': ['kg', 't', 'mt'],
  'DIESEL_MOBILE': ['l', 'kl'],
  'PETROL_MOBILE': ['l', 'kl'],
  'CNG_MOBILE': ['kg', 'scm'],
  'AVIATION_FUEL': ['l', 'kl'],
  'MARINE_FUEL': ['t', 'mt'],
  'GRID_ELECTRICITY_RENEWABLE': ['kwh', 'mwh', 'gwh'],
  'CAPTIVE_ELECTRICITY': ['kwh', 'mwh'],
  'PURCHASED_STEAM': ['t', 'kg', 'mwh'],
  'PURCHASED_HEAT': ['mwh', 'gj'],
  'PURCHASED_COOLING': ['tr', 'kwh', 'mwh'],
  'REFRIGERANT_R22': ['kg'],
  'REFRIGERANT_R410A': ['kg'],
  'REFRIGERANT_R32': ['kg'],
  'REFRIGERANT_R134A': ['kg'],
  'SF6_LEAKAGE': ['kg'],
  'CEMENT_PRODUCTION': ['t', 'mt'],
  'STEEL_PRODUCTION': ['t', 'mt'],
  'ROAD_FREIGHT': ['t', 'tonne-km'],
  'WASTE_DISPOSAL': ['t', 'kg'],
  'WATER_SUPPLY': ['m3', 'kl', 'l'],
  'REFRIGERANT_LEAKAGE': ['kg'],
};

const DATE_RANGES = {
  minYear: 2000,
  maxYear: new Date().getFullYear() + 1,
};

const OCR_CONFUSION_PATTERNS = [
  { pattern: /[0O]{3,}/, description: 'Possible OCR confusion: 0/O confusion' },
  { pattern: /[1Il]{3,}/, description: 'Possible OCR confusion: 1/I/l confusion' },
  { pattern: /[5S]{3,}/, description: 'Possible OCR confusion: 5/S confusion' },
  { pattern: /[8B]{3,}/, description: 'Possible OCR confusion: 8/B confusion' },
  { pattern: /[6G]{3,}/, description: 'Possible OCR confusion: 6/G confusion' },
];

interface AnomalyCheckResult {
  detected: boolean;
  message: string;
  field?: string;
  rawValue?: unknown;
  suggestedResolution?: string;
  type: string;
}

const ANOMALY_RULES: AnomalyRule[] = [
  {
    name: 'quantity_out_of_range',
    type: 'QUANTITY_ANOMALY',
    severity: 'WARNING',
    check: (activity) => {
      const activityType = activity.classification.activityType;
      const quantity = activity.reconstructedActivity.fields.quantity?.value as number;
      const unit = String(activity.reconstructedActivity.fields.unit?.value || '').toLowerCase();

      if (quantity === undefined || quantity === null) {
        return { detected: false, message: '' };
      }

      const threshold = QUANTITY_THRESHOLDS[activity.classification.activityType];
      if (!threshold) return { detected: false, message: '' };

      const qtyInBaseUnit = convertToBaseUnit(quantity, unit);

      if (qtyInBaseUnit < threshold.min || qtyInBaseUnit > threshold.max) {
        return {
          detected: true,
          message: `Quantity ${quantity} ${unit} (${qtyInBaseUnit.toFixed(2)} ${threshold.unit}) for ${activity.classification.activityType} is outside expected range [${threshold.min}, ${threshold.max}] ${threshold.unit}`,
          field: 'quantity',
          rawValue: activity.reconstructedActivity.fields.quantity?.value,
          suggestedResolution: `Verify quantity. Expected range: ${threshold.min}-${threshold.max} ${threshold.unit}`,
          type: 'QUANTITY_ANOMALY',
        };
      }
      return { detected: false, message: '' };
    },
  },
  {
    name: 'unit_incompatible',
    type: 'UNIT_ANOMALY',
    severity: 'ERROR',
    check: (activity) => {
      const activityType = activity.classification.activityType;
      const unit = String(activity.reconstructedActivity.fields.unit?.value || '').toLowerCase();

      const validUnits = UNIT_COMPATIBILITY[activity.classification.activityType];
      if (!validUnits) return { detected: false, message: '' };

      const isValid = validUnits.some(u => unit === u || unit.includes(u));
      if (!isValid && unit) {
        return {
          detected: true,
          message: `Unit "${activity.reconstructedActivity.fields.unit?.value}" is incompatible with activity type ${activity.classification.activityType}. Valid units: ${validUnits.join(', ')}`,
          field: 'unit',
          rawValue: activity.reconstructedActivity.fields.unit?.value,
          suggestedResolution: `Use one of: ${validUnits.join(', ')}`,
          type: 'UNIT_ANOMALY',
        };
      }
      return { detected: false, message: '' };
    },
  },
  {
    name: 'date_out_of_range',
    type: 'DATE_ANOMALY',
    severity: 'WARNING',
    check: (activity) => {
      const dateStr = activity.reconstructedActivity.fields.activityDate?.value as string;
      if (!dateStr) return { detected: false, message: '' };

      const date = new Date(dateStr);
      if (isNaN(date.getTime())) {
        return {
          detected: true,
          message: `Invalid date format: ${dateStr}`,
          field: 'activityDate',
          rawValue: dateStr,
          suggestedResolution: 'Use YYYY-MM-DD format',
          type: 'DATE_ANOMALY',
        };
      }

      const year = date.getFullYear();
      const now = new Date();

      if (year < DATE_RANGES.minYear || year > DATE_RANGES.maxYear) {
        return {
          detected: true,
          message: `Date year ${year} is outside reasonable range [${DATE_RANGES.minYear}, ${DATE_RANGES.maxYear}]`,
          field: 'activityDate',
          rawValue: dateStr,
          suggestedResolution: `Use a date between ${DATE_RANGES.minYear} and ${DATE_RANGES.maxYear}`,
          type: 'DATE_ANOMALY',
        };
      }

      if (date > now) {
        return {
          detected: true,
          message: `Future date detected: ${dateStr}`,
          field: 'activityDate',
          rawValue: dateStr,
          suggestedResolution: 'Verify date is not in the future',
          type: 'DATE_ANOMALY',
        };
      }

      return { detected: false, message: '' };
    },
  },
  {
    name: 'arithmetic_mismatch',
    type: 'ARITHMETIC_ANOMALY',
    severity: 'WARNING',
    check: (activity) => {
      const quantity = activity.reconstructedActivity.fields.quantity?.value as number;
      const rate = activity.reconstructedActivity.fields.rate?.value as number;
      const amount = activity.reconstructedActivity.fields.amount?.value as number;

      if (quantity !== undefined && rate !== undefined && amount !== undefined) {
        const expectedAmount = quantity * rate;
        const variance = Math.abs(amount - expectedAmount) / Math.max(Math.abs(amount), 1);

        if (variance > 0.05) { // 5% tolerance
          return {
            detected: true,
            message: `Arithmetic mismatch: quantity (${activity.reconstructedActivity.fields.quantity?.value}) × rate (${activity.reconstructedActivity.fields.rate?.value}) = ${(activity.reconstructedActivity.fields.quantity?.value as number * activity.reconstructedActivity.fields.rate?.value as number).toFixed(2)} but amount is ${amount}`,
            field: 'amount',
            rawValue: activity.reconstructedActivity.fields.amount?.value,
            suggestedResolution: `Verify quantity × rate = amount. Expected: ${expectedAmount.toFixed(2)}`,
            type: 'ARITHMETIC_ANOMALY',
          };
        }
      }
      return { detected: false, message: '' };
    },
  },
  {
    name: 'ocr_confusion',
    type: 'OCR_ANOMALY',
    severity: 'WARNING',
    check: (activity) => {
      const text = activity.documentProvenance.rawTextSnippet || '';
      const anomalies: AnomalyCheckResult[] = [];

      for (const { pattern, description } of OCR_CONFUSION_PATTERNS) {
        if (pattern.test(activity.documentProvenance.rawTextSnippet || '')) {
          anomalies.push({
            detected: true,
            message: description,
            field: 'rawText',
            rawValue: text.substring(0, 100),
            suggestedResolution: 'Review OCR output for character recognition errors',
            type: 'OCR_ANOMALY',
          });
        }
      }

      // Check for suspicious number patterns
      const quantity = activity.reconstructedActivity.fields.quantity?.value as number;
      if (quantity !== undefined) {
        const qtyStr = String(quantity);
        // Check for repeated digits that might indicate OCR error
        if (/(\d)\1{4,}/.test(qtyStr)) {
          return {
            detected: true,
            message: `Suspicious repeated digit pattern in quantity: ${qtyStr}`,
            field: 'quantity',
            rawValue: activity.reconstructedActivity.fields.quantity?.value,
            suggestedResolution: 'Verify quantity - possible OCR error with repeated digits',
            type: 'OCR_ANOMALY',
          };
        }
      }

      return { detected: anomalies.length > 0, message: anomalies.map(a => a.message).join('; ') };
    },
  },
  {
    name: 'reported_emission_variance',
    type: 'OUT_OF_RANGE',
    severity: 'WARNING',
    check: (activity) => {
      const reportedCo2e = activity.reconstructedActivity.fields.reportedCo2e?.value as number;
      const calculatedCo2e = activity.reconstructedActivity.fields.calculatedCo2e?.value as number;

      if (reportedCo2e !== undefined && calculatedCo2e !== undefined && calculatedCo2e > 0) {
        const variancePct = Math.abs(reportedCo2e - calculatedCo2e) / calculatedCo2e * 100;

        if (variancePct > 20) {
          return {
            detected: true,
            message: `Large variance between reported CO2e (${reportedCo2e}) and calculated CO2e (${calculatedCo2e.toFixed(2)}): ${variancePct.toFixed(1)}%`,
            field: 'reportedCo2e',
            rawValue: activity.reconstructedActivity.fields.reportedCo2e?.value,
            suggestedResolution: 'Investigate large variance. Check emission factors, units, and calculation methodology.',
            type: 'OUT_OF_RANGE',
          };
        } else if (variancePct > 10) {
          return {
            detected: true,
            message: `Moderate variance between reported CO2e (${reportedCo2e}) and calculated CO2e (${calculatedCo2e.toFixed(2)}): ${variancePct.toFixed(1)}%`,
            field: 'reportedCo2e',
            rawValue: activity.reconstructedActivity.fields.reportedCo2e?.value,
            suggestedResolution: 'Review variance. Check units and emission factors.',
            type: 'OUT_OF_RANGE',
          };
        }
      }
      return { detected: false, message: '' };
    },
  },
  {
    name: 'scope_unit_mismatch',
    type: 'UNIT_ANOMALY',
    severity: 'ERROR',
    check: (activity) => {
      const scope = activity.reconstructedActivity.fields.scope?.value as 1 | 2 | 3;
      const unit = String(activity.reconstructedActivity.fields.unit?.value || '').toLowerCase();

      if (!scope || !unit) return { detected: false, message: '' };

      // Scope 1 typically uses volume/mass units for combustion
      if (scope === 1 && ['kwh', 'mwh', 'kva', 'tr'].includes(unit.toLowerCase())) {
        return {
          detected: true,
          message: `Scope 1 activity with energy unit "${activity.reconstructedActivity.fields.unit?.value}" - typically Scope 1 uses volume (L, SCM) or mass (kg, t) units`,
          field: 'unit',
          rawValue: activity.reconstructedActivity.fields.unit?.value,
          suggestedResolution: 'Verify scope and unit combination. Scope 1 combustion typically uses volume/mass units.',
          type: 'UNIT_ANOMALY',
        };
      }

      // Scope 2 typically uses energy units
      if (scope === 2 && ['l', 'kl', 'kg', 't', 'scm', 'nm3', 'm3'].includes(unit.toLowerCase())) {
        return {
          detected: true,
          message: `Scope 2 activity with volume/mass unit "${activity.reconstructedActivity.fields.unit?.value}" - typically Scope 2 uses energy units (kWh, MWh)`,
          field: 'unit',
          rawValue: activity.reconstructedActivity.fields.unit?.value,
          suggestedResolution: 'Verify scope and unit combination. Scope 2 typically uses energy units.',
          type: 'UNIT_ANOMALY',
        };
      }

      return { detected: false, message: '' };
    },
  },
  {
    name: 'missing_critical_fields',
    type: 'OUT_OF_RANGE',
    severity: 'ERROR',
    check: (activity) => {
      const missing = activity.reconstructedActivity.missingRequiredFields;
      if (missing.length > 0) {
        return {
          detected: true,
          message: `Missing required fields: ${missing.join(', ')}`,
          field: missing[0],
          rawValue: null,
          suggestedResolution: `Provide missing required fields: ${missing.join(', ')}`,
          type: 'OUT_OF_RANGE',
        };
      }
      return { detected: false, message: '' };
    },
  },
  {
    name: 'negative_quantity',
    type: 'QUANTITY_ANOMALY',
    severity: 'ERROR',
    check: (activity) => {
      const quantity = activity.reconstructedActivity.fields.quantity?.value as number;
      if (quantity !== undefined && quantity < 0) {
        return {
          detected: true,
          message: `Negative quantity detected: ${quantity}`,
          field: 'quantity',
          rawValue: activity.reconstructedActivity.fields.quantity?.value,
          suggestedResolution: 'Quantity cannot be negative. Verify data extraction.',
          type: 'QUANTITY_ANOMALY',
        };
      }
      return { detected: false, message: '' };
    },
  },
  {
    name: 'zero_quantity',
    type: 'QUANTITY_ANOMALY',
    severity: 'WARNING',
    check: (activity) => {
      const quantity = activity.reconstructedActivity.fields.quantity?.value as number;
      if (quantity === 0) {
        return {
          detected: true,
          message: `Zero quantity detected - may indicate missing data`,
          field: 'quantity',
          rawValue: activity.reconstructedActivity.fields.quantity?.value,
          suggestedResolution: 'Verify if zero quantity is intentional or data extraction issue.',
          type: 'QUANTITY_ANOMALY',
        };
      }
      return { detected: false, message: '' };
    },
  },
  {
    name: 'scope_category_mismatch',
    type: 'OUT_OF_RANGE',
    severity: 'WARNING',
    check: (activity) => {
      const scope = activity.classification.scope;
      const category = activity.classification.category;
      const activityType = activity.classification.activityType;

      const expected = validateActivityScopeCategory(activityType, scope, category);
      if (!expected.valid) {
        return {
          detected: true,
          message: `Scope/Category mismatch for ${activityType}: got Scope ${scope}, ${category} but expected Scope ${expected.expectedScope}, ${expected.expectedCategory}`,
          field: 'scope',
          rawValue: { scope, category },
          suggestedResolution: `Correct scope to ${expected.expectedScope} and category to ${expected.expectedCategory}`,
          type: 'OUT_OF_RANGE',
        };
      }
      return { detected: false, message: '' };
    },
  },
  {
    name: 'electricity_vs_dg_reconciliation',
    type: 'QUANTITY_ANOMALY',
    severity: 'WARNING',
    check: (activity) => {
      const activityType = activity.classification.activityType;
      
      // Check if this is diesel combustion for DG/Generator
      const isDGActivity = activityType === 'DIESEL_COMBUSTION' && 
        (activity.reconstructedActivity.fields.contextHints?.value as string[])?.some((h: string) => 
          ['generator', 'dg', 'dg set', 'backup', 'standby', 'emergency'].includes(h.toLowerCase())
        );
      
      // Check if this is grid electricity
      const isGridElectricity = activityType === 'GRID_ELECTRICITY' || activityType === 'CAPTIVE_ELECTRICITY';
      
      if (isDGActivity) {
        return {
          detected: true,
          message: `Diesel Generator (DG) activity detected. Verify this is not double-counted with grid electricity consumption for the same facility/period. DG sets typically provide backup power - ensure grid electricity and DG diesel are not both reporting the same energy consumption.`,
          field: 'activityType',
          rawValue: activityType,
          suggestedResolution: 'Cross-reference with electricity bills for the same facility/period. If DG runs only during grid outages, ensure no double-counting of energy consumption.',
          type: 'QUANTITY_ANOMALY',
        };
      }
      
      if (isGridElectricity) {
        return {
          detected: true,
          message: `Grid electricity activity detected. Check if facility has on-site DG sets - diesel consumption for backup generation should be reported separately under Scope 1, not conflated with grid electricity under Scope 2.`,
          field: 'activityType',
          rawValue: activityType,
          suggestedResolution: 'Verify facility has separate diesel generator fuel records. Grid electricity (Scope 2) and DG diesel (Scope 1) must be reported separately.',
          type: 'QUANTITY_ANOMALY',
        };
      }
      
      return { detected: false, message: '' };
    },
  },
];

function convertToBaseUnit(quantity: number, unit: string): number {
  const unitLower = unit.toLowerCase();
  const conversions: Record<string, number> = {
    'kl': 1000, 'ml': 0.001, 'm3': 1000, 'scm': 1, 'nm3': 1,
    'kg': 1, 't': 1000, 'mt': 1000, 'lb': 0.453592,
    'kwh': 1, 'mwh': 1000, 'gwh': 1000000,
    'km': 1000, 'm': 1, 'cm': 0.01, 'mm': 0.001,
    'tr': 3.517, // 1 TR = 3.517 kW
  };
  return quantity * (conversions[quantity.toString().toLowerCase()] || 1);
}

export function detectAnomalies(
  activities: AIExtractedActivity[],
  context?: import('./types').AIExtractionContext
): import('./types').AIExtractionWarning[] {
  const warnings: import('./types').AIExtractionWarning[] = [];

  for (const activity of activities) {
    for (const rule of ANOMALY_RULES) {
      const result = rule.check(activity);
      if (result.detected) {
        warnings.push({
          code: rule.name.toUpperCase(),
          message: result.message,
          severity: rule.severity,
          field: result.field,
          rawValue: result.rawValue,
          suggestedResolution: result.suggestedResolution,
          anomalyType: rule.type,
        });
      }
    }
  }

  return warnings;
}

export function getAnomalyRules(): AnomalyRule[] {
  return [...ANOMALY_RULES];
}

export function addAnomalyRule(rule: AnomalyRule): void {
  ANOMALY_RULES.push(rule);
}

export function validateActivityData(activity: import('./types').AIExtractedActivity): {
  valid: boolean;
  errors: string[];
  warnings: string[];
} {
  const errors: string[] = [];
  const warnings: string[] = [];

  // Check required fields
  const requiredFields = ['activityType', 'quantity', 'unit', 'activityDate'];
  for (const field of requiredFields) {
    if (!activity.reconstructedActivity.fields[field as keyof typeof activity.reconstructedActivity.fields]) {
      errors.push(`Missing required field: ${field}`);
    }
  }

  // Check quantity
  const quantity = activity.reconstructedActivity.fields.quantity?.value as number;
  if (quantity !== undefined) {
    if (quantity < 0) {
      errors.push('Quantity cannot be negative');
    } else if (quantity === 0) {
      warnings.push('Quantity is zero - verify if intentional');
    }
  }

  // Check date
  const dateStr = activity.reconstructedActivity.fields.activityDate?.value as string;
  if (dateStr) {
    const date = new Date(dateStr);
    if (isNaN(date.getTime())) {
      errors.push('Invalid activity date format');
    } else if (date > new Date()) {
      warnings.push('Activity date is in the future');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

export function getQuantityThreshold(activityType: string): { min: number; max: number; unit: string } | null {
  return QUANTITY_THRESHOLDS[activityType] || null;
}

export function getValidUnits(activityType: string): string[] {
  return UNIT_COMPATIBILITY[activityType] || [];
}

export function areUnitsCompatibleWithActivity(activityType: string, unit: string): boolean {
  const validUnits = UNIT_COMPATIBILITY[activityType];
  if (!validUnits) return true; // Unknown activity, allow
  const unitLower = unit.toLowerCase();
  return validUnits.some(u => unitLower === u || unitLower.includes(u));
}

export function getExpectedUnitGroup(activityType: string): string {
  const activity = getActivityTaxonomy().find(a => a.code === activityType);
  return activity?.unitGroup || 'unknown';
}

export function getActivityTaxonomy() {
  return [
    { code: 'GRID_ELECTRICITY', unitGroup: 'energy' },
    { code: 'DIESEL_COMBUSTION', unitGroup: 'volume' },
    { code: 'PETROL_COMBUSTION', unitGroup: 'volume' },
    { code: 'NATURAL_GAS_COMBUSTION', unitGroup: 'volume' },
    { code: 'LPG_COMBUSTION', unitGroup: 'mass' },
    { code: 'FUEL_OIL_COMBUSTION', unitGroup: 'volume' },
    { code: 'COAL_COMBUSTION', unitGroup: 'mass' },
    { code: 'BIOMASS_COMBUSTION', unitGroup: 'mass' },
    { code: 'DIESEL_MOBILE', unitGroup: 'volume' },
    { code: 'PETROL_MOBILE', unitGroup: 'volume' },
    { code: 'CNG_MOBILE', unitGroup: 'volume' },
    { code: 'AVIATION_FUEL', unitGroup: 'volume' },
    { code: 'MARINE_FUEL', unitGroup: 'mass' },
    { code: 'GRID_ELECTRICITY_RENEWABLE', unitGroup: 'energy' },
    { code: 'CAPTIVE_ELECTRICITY', unitGroup: 'energy' },
    { code: 'PURCHASED_STEAM', unitGroup: 'energy' },
    { code: 'PURCHASED_HEAT', unitGroup: 'energy' },
    { code: 'PURCHASED_COOLING', unitGroup: 'energy' },
    { code: 'REFRIGERANT_R22', unitGroup: 'mass' },
    { code: 'REFRIGERANT_R410A', unitGroup: 'mass' },
    { code: 'REFRIGERANT_R32', unitGroup: 'mass' },
    { code: 'REFRIGERANT_R134A', unitGroup: 'mass' },
    { code: 'SF6_LEAKAGE', unitGroup: 'mass' },
    { code: 'CEMENT_PRODUCTION', unitGroup: 'mass' },
    { code: 'STEEL_PRODUCTION', unitGroup: 'mass' },
    { code: 'ROAD_FREIGHT', unitGroup: 'mass' },
    { code: 'WASTE_DISPOSAL', unitGroup: 'mass' },
    { code: 'WATER_SUPPLY', unitGroup: 'volume' },
    { code: 'REFRIGERANT_LEAKAGE', unitGroup: 'mass' },
  ];
}