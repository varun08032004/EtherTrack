/**
 * Deterministic Quantity Normalizer
 * 
 * Extracts and normalizes quantities from model output with support for:
 * - Indian numbering (1,25,430; 12.5 lakh; 1.25 crore)
 * - Unit variations (kWh, KWH, units; L, KL, ltr; kg, tonne, MT)
 * - Decimal formats (2.45 KL → 2450 L)
 * - Whitespace and punctuation normalization
 */

export interface NormalizedQuantity {
  value: number;
  originalText: string;
  detectedUnit: string;
  canonicalUnit: string;
  confidence: number;
  warnings: string[];
}

export interface QuantityExtractionResult {
  quantities: NormalizedQuantity[];
  warnings: string[];
}

// Canonical unit taxonomy
export const CANONICAL_UNITS = {
  // Energy
  energy: {
    kwh: ['kwh', 'kwh', 'kwhr', 'kw h', 'units', 'unit', 'electricity units', 'energy units'],
    mwh: ['mwh', 'megawatt hour', 'megawatt hours', 'megawatt-hour', 'megawatt-hours'],
    gwh: ['gwh', 'gigawatt hour', 'gigawatt hours'],
    wh: ['wh', 'watt hour', 'watt hours'],
    kj: ['kj', 'kilojoule', 'kilojoules'],
    mj: ['mj', 'megajoule', 'megajoules'],
    gj: ['gj', 'gigajoule', 'gigajoules'],
  },
  // Volume
  volume: {
    l: ['l', 'litre', 'liter', 'litres', 'liters', 'ltr', 'lts', 'lit'],
    kl: ['kl', 'kilolitre', 'kiloliter', 'kilo litre', 'kilo liter', 'kL'],
    ml: ['ml', 'millilitre', 'milliliter', 'mL'],
    m3: ['m3', 'm³', 'cubic meter', 'cubic metre', 'cu m', 'cum'],
    scm: ['scm', 'standard cubic meter', 'standard cubic metre'],
    nm3: ['nm3', 'nm³', 'normal cubic meter'],
  },
  // Mass
  mass: {
    kg: ['kg', 'kilogram', 'kilograms', 'kgs'],
    tonne: ['tonne', 'tonnes', 't', 'mt', 'metric ton', 'metric tons', 'ton', 'tons'],
    g: ['g', 'gram', 'grams'],
    lb: ['lb', 'lbs', 'pound', 'pounds'],
  },
  // Distance
  distance: {
    km: ['km', 'kilometer', 'kilometre', 'kilometers', 'kilometres'],
    m: ['m', 'meter', 'metre', 'meters', 'metres'],
    mi: ['mi', 'mile', 'miles'],
  },
  // Composite units
  composite: {
    tkm: ['tkm', 'tonne-km', 'tonne-kilometer', 'tonne-kilometre', 'ton-km'],
    pkm: ['pkm', 'passenger-km', 'passenger-kilometer', 'passenger-kilometre'],
    shipment: ['shipment', 'shipments'],
  },
} as const;

// Reverse lookup: alias -> canonical unit
function buildAliasMap(): Map<string, { canonical: string; dimension: string; factor: number }> {
  const map = new Map<string, { canonical: string; dimension: string; factor: number }>();
  
  // Energy (base: kWh)
  map.set('kwh', { canonical: 'kwh', dimension: 'energy', factor: 1 });
  map.set('kwhr', { canonical: 'kwh', dimension: 'energy', factor: 1 });
  map.set('kw h', { canonical: 'kwh', dimension: 'energy', factor: 1 });
  map.set('units', { canonical: 'kwh', dimension: 'energy', factor: 1 });
  map.set('unit', { canonical: 'kwh', dimension: 'energy', factor: 1 });
  map.set('electricity units', { canonical: 'kwh', dimension: 'energy', factor: 1 });
  map.set('energy units', { canonical: 'kwh', dimension: 'energy', factor: 1 });
  map.set('mwh', { canonical: 'mwh', dimension: 'energy', factor: 1000 });
  map.set('megawatt hour', { canonical: 'mwh', dimension: 'energy', factor: 1000 });
  map.set('megawatt hours', { canonical: 'mwh', dimension: 'energy', factor: 1000 });
  map.set('gwh', { canonical: 'gwh', dimension: 'energy', factor: 1000000 });
  map.set('wh', { canonical: 'wh', dimension: 'energy', factor: 0.001 });
  map.set('kj', { canonical: 'kj', dimension: 'energy', factor: 1/3600 }); // to kWh
  map.set('mj', { canonical: 'mj', dimension: 'energy', factor: 1/3.6 });
  map.set('gj', { canonical: 'gj', dimension: 'energy', factor: 1000/3.6 });
  
  // Volume (base: L)
  map.set('l', { canonical: 'l', dimension: 'volume', factor: 1 });
  map.set('litre', { canonical: 'l', dimension: 'volume', factor: 1 });
  map.set('liter', { canonical: 'l', dimension: 'volume', factor: 1 });
  map.set('litres', { canonical: 'l', dimension: 'volume', factor: 1 });
  map.set('liters', { canonical: 'l', dimension: 'volume', factor: 1 });
  map.set('ltr', { canonical: 'l', dimension: 'volume', factor: 1 });
  map.set('lts', { canonical: 'l', dimension: 'volume', factor: 1 });
  map.set('lit', { canonical: 'l', dimension: 'volume', factor: 1 });
  map.set('kl', { canonical: 'kl', dimension: 'volume', factor: 1000 });
  map.set('kilolitre', { canonical: 'kl', dimension: 'volume', factor: 1000 });
  map.set('kiloliter', { canonical: 'kl', dimension: 'volume', factor: 1000 });
  map.set('ml', { canonical: 'ml', dimension: 'volume', factor: 0.001 });
  map.set('m3', { canonical: 'm3', dimension: 'volume', factor: 1000 });
  map.set('scm', { canonical: 'scm', dimension: 'volume', factor: 1 });
  map.set('nm3', { canonical: 'nm3', dimension: 'volume', factor: 1 });
  
  // Mass (base: kg)
  map.set('kg', { canonical: 'kg', dimension: 'mass', factor: 1 });
  map.set('kilogram', { canonical: 'kg', dimension: 'mass', factor: 1 });
  map.set('kilograms', { canonical: 'kg', dimension: 'mass', factor: 1 });
  map.set('kgs', { canonical: 'kg', dimension: 'mass', factor: 1 });
  map.set('tonne', { canonical: 'tonne', dimension: 'mass', factor: 1000 });
  map.set('tonnes', { canonical: 'tonne', dimension: 'mass', factor: 1000 });
  map.set('t', { canonical: 'tonne', dimension: 'mass', factor: 1000 });
  map.set('mt', { canonical: 'tonne', dimension: 'mass', factor: 1000 });
  map.set('metric ton', { canonical: 'tonne', dimension: 'mass', factor: 1000 });
  map.set('ton', { canonical: 'tonne', dimension: 'mass', factor: 1000 });
  map.set('tons', { canonical: 'tonne', dimension: 'mass', factor: 1000 });
  
  // Distance (base: km)
  map.set('km', { canonical: 'km', dimension: 'distance', factor: 1 });
  map.set('kilometer', { canonical: 'km', dimension: 'distance', factor: 1 });
  map.set('kilometre', { canonical: 'km', dimension: 'distance', factor: 1 });
  map.set('m', { canonical: 'm', dimension: 'distance', factor: 0.001 });
  
  // Composite
  map.set('tkm', { canonical: 'tkm', dimension: 'composite', factor: 1 });
  map.set('tonne-km', { canonical: 'tkm', dimension: 'composite', factor: 1 });
  map.set('pkm', { canonical: 'pkm', dimension: 'composite', factor: 1 });
  map.set('shipment', { canonical: 'shipment', dimension: 'composite', factor: 1 });
  map.set('shipments', { canonical: 'shipment', dimension: 'composite', factor: 1 });
  
  return map;
}

const ALIAS_MAP = buildAliasMap();

/**
 * Parse Indian number formats:
 * 1,25,430 → 125430
 * 12.5 lakh → 1250000
 * 1.25 crore → 12500000
 * 2.45 KL → 2.45 (with unit 'kl' → 2450 L)
 * 2,450 L → 2450
 */
export function parseIndianNumber(text: string): { value: number | null; multiplier: number; cleanText: string } {
  if (!text || typeof text !== 'string') return { value: null, multiplier: 1, cleanText: '' };
  
  const original = text.trim();
  let clean = original.toLowerCase().replace(/[₹$€£,\s]/g, '');
  
  // Check for lakh/crore multipliers BEFORE removing them
  let multiplier = 1;
  if (clean.includes('lakh') || clean.includes('lac')) {
    multiplier = 100000;
    clean = clean.replace(/lakh|lac/g, '');
  } else if (clean.includes('crore')) {
    multiplier = 10000000;
    clean = clean.replace(/crore/g, '');
  } else if (clean.includes('million')) {
    multiplier = 1000000;
    clean = clean.replace(/million/g, '');
  } else if (clean.includes('billion')) {
    multiplier = 1000000000;
    clean = clean.replace(/billion/g, '');
  } else if (clean.includes('thousand')) {
    multiplier = 1000;
    clean = clean.replace(/thousand/g, '');
  }
  
  // Remove any remaining non-numeric chars except decimal point
  clean = clean.replace(/[^0-9.]/g, '');
  
  const value = parseFloat(clean);
  if (isNaN(value)) return { value: null, multiplier: 1, cleanText: original };
  
  return { value: value * multiplier, multiplier, cleanText: original };
}

/**
 * Extract unit from text and map to canonical
 */
export function extractAndCanonicalizeUnit(text: string): { canonical: string; dimension: string; confidence: number } | null {
  if (!text) return null;
  
  const normalized = text.toLowerCase().trim().replace(/[.,;:]+/g, '');
  
  // Direct match
  if (ALIAS_MAP.has(normalized)) {
    return { ...ALIAS_MAP.get(normalized)!, confidence: 1.0 };
  }
  
  // Partial match (check if normalized contains a known alias)
  for (const [alias, info] of ALIAS_MAP) {
    if (normalized.includes(alias) || alias.includes(normalized)) {
      return { ...info, confidence: 0.8 };
    }
  }
  
  return null;
}

/**
 * Main quantity extraction and normalization
 */
export function extractAndNormalizeQuantities(text: string): QuantityExtractionResult {
  const warnings: string[] = [];
  const quantities: NormalizedQuantity[] = [];
  
  if (!text) return { quantities, warnings };
  
  // Pattern: number + optional unit (handles Indian formats, decimals, units)
  const patterns = [
    // Number with explicit unit: "1,25,430 kWh", "2.45 KL", "12.5 lakh litres"
    /(\d{1,3}(?:[,\s]\d{3})*(?:\.\d+)?)\s*([a-zA-Zµ%°\/]+.*?)(?=\s|$|[.,;:])/g,
    // Indian format with lakh/crore: "12.5 lakh", "1.25 crore"
    /(\d+(?:\.\d+)?)\s*(lakh|lac|crore|million|billion|thousand)\s*([a-zA-Zµ%°\/]+)?/gi,
    // Simple number + unit: "2450 L", "125430 kWh"
    /(\d+(?:,\d{3})*(?:\.\d+)?)\s*([a-zA-Z]{1,10})(?=\s|$|[.,;:])/g,
  ];
  
  const seen = new Set<string>();
  
  for (const pattern of patterns) {
    let match;
    while ((match = pattern.exec(text)) !== null) {
      const fullMatch = match[0];
      const numberPart = match[1];
      const unitPart = match[2] || match[3] || '';
      
      // Skip if we've seen this combination
      const key = `${numberPart}|${unitPart}`;
      if (seen.has(key)) continue;
      seen.add(key);
      
      // Parse the number (handles Indian formats)
      const parsed = parseIndianNumber(numberPart + (match[2] ? ` ${match[2]}` : ''));
      if (parsed.value === null) continue;
      
      // Extract and canonicalize unit
      const unitInfo = extractAndCanonicalizeUnit(unitPart);
      if (!unitInfo) {
        warnings.push(`Unknown unit: "${unitPart}" in "${fullMatch}"`);
        continue;
      }
      
      // Apply unit conversion factor if needed (e.g., KL → L, MWh → kWh)
      let finalValue = parsed.value;
      let canonicalUnit = unitInfo.canonical;
      
      // Convert to base unit for consistency
      if (unitInfo.dimension === 'energy') {
        if (canonicalUnit === 'mwh') {
          finalValue = finalValue * 1000;
          canonicalUnit = 'kwh';
        } else if (canonicalUnit === 'gwh') {
          finalValue = finalValue * 1000000;
          canonicalUnit = 'kwh';
        } else if (canonicalUnit === 'wh') {
          finalValue = finalValue / 1000;
          canonicalUnit = 'kwh';
        }
      } else if (unitInfo.dimension === 'volume') {
        if (canonicalUnit === 'kl') {
          finalValue = finalValue * 1000;
          canonicalUnit = 'l';
        } else if (canonicalUnit === 'ml') {
          finalValue = finalValue / 1000;
          canonicalUnit = 'l';
        }
      } else if (unitInfo.dimension === 'mass') {
        if (canonicalUnit === 'tonne') {
          finalValue = finalValue * 1000;
          canonicalUnit = 'kg';
        }
      }
      
      quantities.push({
        value: finalValue,
        originalText: fullMatch,
        detectedUnit: unitPart,
        canonicalUnit,
        confidence: unitInfo.confidence,
        warnings: [],
      });
    }
  }
  
  return { quantities, warnings };
}

/**
 * Validate quantity-unit compatibility
 * e.g., electricity should be in energy units, diesel in volume/mass
 */
export function validateQuantityUnitPair(
  activityType: string,
  canonicalUnit: string,
  quantity: number
): { valid: boolean; warnings: string[] } {
  const warnings: string[] = [];
  
  const expectedUnits: Record<string, string[]> = {
    GRID_ELECTRICITY: ['kwh', 'mwh', 'gwh', 'wh'],
    DIESEL_COMBUSTION: ['l', 'kl', 'ml', 'kg', 'tonne'],
    PETROL_COMBUSTION: ['l', 'kl', 'ml', 'kg', 'tonne'],
    LPG_COMBUSTION: ['kg', 'tonne', 'l', 'kl'],
    NATURAL_GAS_COMBUSTION: ['scm', 'nm3', 'm3', 'kg', 'tonne'],
    COAL_COMBUSTION: ['kg', 'tonne'],
    BUSINESS_TRAVEL_AIR: ['km', 'pkm'],
    ROAD_FREIGHT: ['tkm', 'km'],
    UPSTREAM_TRANSPORT: ['tkm', 'km', 'shipment'],
    PURCHASED_GOODS_SERVICES: ['kg', 'tonne', 'shipment'],
    WASTE_LANDFILL: ['kg', 'tonne'],
    REFRIGERANT_R410A: ['kg', 'tonne'],
    STEAM_PURCHASED: ['kg', 'tonne', 'mwh'],
  };
  
  const expected = expectedUnits[activityType];
  if (!expected) return { valid: true, warnings: [] };
  
  const isValid = expected.includes(canonicalUnit);
  if (!isValid) {
    warnings.push(`Activity ${activityType} typically uses units: ${expected.join(', ')}; got ${canonicalUnit}`);
  }
  
  return { valid: isValid, warnings };
}

/**
 * Validate that quantity is reasonable for the activity type
 */
export function validateQuantityRange(
  activityType: string,
  value: number,
  unit: string
): { valid: boolean; warnings: string[] } {
  const warnings: string[] = [];
  
  const ranges: Record<string, { min: number; max: number; unit: string }> = {
    GRID_ELECTRICITY: { min: 1, max: 10000000, unit: 'kwh' },
    DIESEL_COMBUSTION: { min: 0.1, max: 100000, unit: 'l' },
    PETROL_COMBUSTION: { min: 0.1, max: 50000, unit: 'l' },
    LPG_COMBUSTION: { min: 0.1, max: 50000, unit: 'kg' },
    NATURAL_GAS_COMBUSTION: { min: 1, max: 1000000, unit: 'scm' },
    COAL_COMBUSTION: { min: 1, max: 10000000, unit: 'kg' },
    BUSINESS_TRAVEL_AIR: { min: 100, max: 20000, unit: 'km' },
    ROAD_FREIGHT: { min: 10, max: 1000000, unit: 'tkm' },
  };
  
  const range = ranges[activityType];
  if (!range) return { valid: true, warnings: [] };
  
  // Convert to range unit if needed
  let checkValue = value;
  let checkUnit = unit;
  
  if (unit !== range.unit) {
    // Try to convert (simplified)
    warnings.push(`Cannot validate range: quantity in ${unit} but expected ${range.unit}`);
    return { valid: true, warnings };
  }
  
  if (value < range.min || value > range.max) {
    warnings.push(`Quantity ${value} ${unit} outside typical range for ${activityType} (${range.min}-${range.max} ${range.unit})`);
    return { valid: false, warnings };
  }
  
  return { valid: true, warnings: [] };
}

export { CANONICAL_UNITS, ALIAS_MAP };