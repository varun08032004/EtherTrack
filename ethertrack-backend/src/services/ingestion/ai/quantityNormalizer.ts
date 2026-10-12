/**
 * Quantity Normalizer - Inlined to avoid module resolution issues
 * Extracted from twoPassExtractor.ts
 */

interface NormalizedQuantity {
  value: number;
  originalText: string;
  detectedUnit: string;
  canonicalUnit: string;
  confidence: number;
  warnings: string[];
}

interface QuantityExtractionResult {
  quantities: NormalizedQuantity[];
  warnings: string[];
}

// Canonical unit taxonomy
const CANONICAL_UNITS = {
  energy: {
    kwh: ['kwh', 'kwh', 'kwhr', 'kw h', 'units', 'unit', 'electricity units', 'energy units'],
    mwh: ['mwh', 'megawatt hour', 'megawatt hours', 'megawatt-hour', 'megawatt-hours'],
    gwh: ['gwh', 'gigawatt hour', 'gigawatt hours'],
    wh: ['wh', 'watt hour', 'watt hours'],
    kj: ['kj', 'kilojoule', 'kilojoules'],
    mj: ['mj', 'megajoule', 'megajoules'],
    gj: ['gj', 'gigajoule', 'gigajoules'],
  },
  volume: {
    l: ['l', 'litre', 'liter', 'litres', 'liters', 'ltr', 'lts', 'lit'],
    kl: ['kl', 'kilolitre', 'kiloliter', 'kilo litre', 'kilo liter', 'kL'],
    ml: ['ml', 'millilitre', 'milliliter', 'mL'],
    m3: ['m3', 'm³', 'cubic meter', 'cubic metre', 'cu m', 'cum'],
    scm: ['scm', 'standard cubic meter', 'standard cubic metre'],
    nm3: ['nm3', 'nm³', 'normal cubic meter'],
  },
  mass: {
    kg: ['kg', 'kilogram', 'kilograms', 'kgs'],
    tonne: ['tonne', 'tonnes', 't', 'mt', 'metric ton', 'metric tons', 'ton', 'tons'],
    g: ['g', 'gram', 'grams'],
    lb: ['lb', 'lbs', 'pound', 'pounds'],
  },
  distance: {
    km: ['km', 'kilometer', 'kilometre', 'kilometers', 'kilometres'],
    m: ['m', 'meter', 'metre', 'meters', 'metres'],
    mi: ['mi', 'mile', 'miles'],
  },
  composite: {
    tkm: ['tkm', 'tonne-km', 'tonne-kilometer', 'tonne-kilometre', 'ton-km'],
    pkm: ['pkm', 'passenger-km', 'passenger-kilometer', 'passenger-kilometre'],
    shipment: ['shipment', 'shipments'],
  },
} as const;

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
  map.set('kj', { canonical: 'kj', dimension: 'energy', factor: 1/3600 });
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

  // Mass (base: tonne for industrial, kg for commercial)
  map.set('kg', { canonical: 'kg', dimension: 'mass', factor: 1 });
  map.set('kilogram', { canonical: 'kg', dimension: 'mass', factor: 1 });
  map.set('kilograms', { canonical: 'kg', dimension: 'mass', factor: 1 });
  map.set('kgs', { canonical: 'kg', dimension: 'mass', factor: 1 });
  map.set('tonne', { canonical: 'tonne', dimension: 'mass', factor: 1 });
  map.set('tonnes', { canonical: 'tonne', dimension: 'mass', factor: 1 });
  map.set('t', { canonical: 'tonne', dimension: 'mass', factor: 1 });
  map.set('mt', { canonical: 'tonne', dimension: 'mass', factor: 1 });
  map.set('metric ton', { canonical: 'tonne', dimension: 'mass', factor: 1 });
  map.set('metric tons', { canonical: 'tonne', dimension: 'mass', factor: 1 });
  map.set('ton', { canonical: 'tonne', dimension: 'mass', factor: 1 });
  map.set('tons', { canonical: 'tonne', dimension: 'mass', factor: 1 });
  map.set('g', { canonical: 'g', dimension: 'mass', factor: 0.001 });
  map.set('lb', { canonical: 'lb', dimension: 'mass', factor: 0.453592 });
  map.set('lbs', { canonical: 'lb', dimension: 'mass', factor: 0.453592 });
  map.set('pound', { canonical: 'lb', dimension: 'mass', factor: 0.453592 });
  map.set('pounds', { canonical: 'lb', dimension: 'mass', factor: 0.453592 });

  // Distance (base: km)
  map.set('km', { canonical: 'km', dimension: 'distance', factor: 1 });
  map.set('kilometer', { canonical: 'km', dimension: 'distance', factor: 1 });
  map.set('kilometre', { canonical: 'km', dimension: 'distance', factor: 1 });
  map.set('kilometers', { canonical: 'km', dimension: 'distance', factor: 1 });
  map.set('kilometres', { canonical: 'km', dimension: 'distance', factor: 1 });
  map.set('m', { canonical: 'm', dimension: 'distance', factor: 0.001 });
  map.set('meter', { canonical: 'm', dimension: 'distance', factor: 0.001 });
  map.set('metre', { canonical: 'm', dimension: 'distance', factor: 0.001 });
  map.set('meters', { canonical: 'm', dimension: 'distance', factor: 0.001 });
  map.set('metres', { canonical: 'm', dimension: 'distance', factor: 0.001 });
  map.set('mi', { canonical: 'mi', dimension: 'distance', factor: 1.60934 });
  map.set('mile', { canonical: 'mi', dimension: 'distance', factor: 1.60934 });
  map.set('miles', { canonical: 'mi', dimension: 'distance', factor: 1.60934 });

  // Composite units
  map.set('tkm', { canonical: 'tkm', dimension: 'composite', factor: 1 });
  map.set('tonne-km', { canonical: 'tkm', dimension: 'composite', factor: 1 });
  map.set('tonne-kilometer', { canonical: 'tkm', dimension: 'composite', factor: 1 });
  map.set('tonne-kilometre', { canonical: 'tkm', dimension: 'composite', factor: 1 });
  map.set('ton-km', { canonical: 'tkm', dimension: 'composite', factor: 1 });
  map.set('pkm', { canonical: 'pkm', dimension: 'composite', factor: 1 });
  map.set('passenger-km', { canonical: 'pkm', dimension: 'composite', factor: 1 });
  map.set('passenger-kilometer', { canonical: 'pkm', dimension: 'composite', factor: 1 });
  map.set('passenger-kilometre', { canonical: 'pkm', dimension: 'composite', factor: 1 });
  map.set('shipment', { canonical: 'shipment', dimension: 'composite', factor: 1 });
  map.set('shipments', { canonical: 'shipment', dimension: 'composite', factor: 1 });

  return map;
}

const ALIAS_MAP = buildAliasMap();

function parseIndianNumber(text: string): { value: number | null; multiplier: number; cleanText: string } {
  const cleanText = text.replace(/[,\s]/g, '').trim();
  let multiplier = 1;

  if (cleanText.toLowerCase().includes('lakh')) {
    multiplier = 100000;
    const numPart = cleanText.toLowerCase().replace('lakh', '').trim();
    const value = parseFloat(numPart);
    return { value: isNaN(value) ? null : value, multiplier, cleanText };
  }

  if (cleanText.toLowerCase().includes('crore')) {
    multiplier = 10000000;
    const numPart = cleanText.toLowerCase().replace('crore', '').trim();
    const value = parseFloat(numPart);
    return { value: isNaN(value) ? null : value, multiplier, cleanText };
  }

  const value = parseFloat(cleanText);
  return { value: isNaN(value) ? null : value, multiplier, cleanText };
}

export function extractAndCanonicalizeUnit(text: string): { canonical: string; dimension: string; confidence: number } | null {
  if (!text || typeof text !== 'string') return null;

  const normalized = text.toLowerCase().trim();
  const alias = ALIAS_MAP.get(normalized);
  if (alias) return { ...alias, confidence: 0.95 };

  for (const [key, value] of ALIAS_MAP.entries()) {
    if (normalized.includes(key)) {
      return { ...value, confidence: 0.7 };
    }
  }

  return null;
}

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
    warnings.push('Activity ' + activityType + ' typically uses units: ' + expected.join(', ') + '; got ' + canonicalUnit);
  }

  return { valid: isValid, warnings };
}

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

  if (unit !== range.unit) {
    warnings.push('Cannot validate range: quantity in ' + unit + ' but expected ' + range.unit);
    return { valid: true, warnings };
  }

  if (value < range.min || value > range.max) {
    warnings.push('Quantity ' + value + ' ' + unit + ' outside typical range for ' + activityType + ' (' + range.min + '-' + range.max + ' ' + range.unit + ')');
    return { valid: false, warnings };
  }

  return { valid: true, warnings: [] };
}

export function extractAndParseJSON(content: string): unknown {
  if (!content || typeof content !== 'string') {
    return null;
  }

  // Try direct JSON parse first
  try {
    return JSON.parse(content);
  } catch {
    // Continue to extraction attempts
  }

  // Try to extract JSON from markdown code fences
  const codeFenceMatch = content.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (codeFenceMatch) {
    const extracted = codeFenceMatch[1].trim();
    try {
      return JSON.parse(extracted);
    } catch {
      // Continue to extraction attempts
    }
  }

  // Try to find JSON object in the content using balanced brace matching
  // This handles cases where there's prose before/after the JSON
  let braceCount = 0;
  let startIdx = -1;
  let inString = false;
  let escapeNext = false;
  
  for (let i = 0; i < content.length; i++) {
    const char = content[i];
    
    if (escapeNext) {
      escapeNext = false;
      continue;
    }
    
    if (char === '\\') {
      escapeNext = true;
      continue;
    }
    
    if (char === '"' && !escapeNext) {
      inString = !inString;
      continue;
    }
    
    if (inString) continue;
    
    if (char === '{') {
      if (braceCount === 0) startIdx = i;
      braceCount++;
    } else if (char === '}') {
      braceCount--;
      if (braceCount === 0 && startIdx !== -1) {
        const candidateJson = content.substring(startIdx, i + 1);
        try {
          return JSON.parse(candidateJson);
        } catch {
          // Continue searching for next valid JSON object
          startIdx = -1;
        }
      }
    }
  }

  // Try to find JSON array in the content using balanced bracket matching
  let bracketCount = 0;
  let arrayStartIdx = -1;
  inString = false;
  escapeNext = false;
  
  for (let i = 0; i < content.length; i++) {
    const char = content[i];
    
    if (escapeNext) {
      escapeNext = false;
      continue;
    }
    
    if (char === '\\') {
      escapeNext = true;
      continue;
    }
    
    if (char === '"' && !escapeNext) {
      inString = !inString;
      continue;
    }
    
    if (inString) continue;
    
    if (char === '[') {
      if (bracketCount === 0) arrayStartIdx = i;
      bracketCount++;
    } else if (char === ']') {
      bracketCount--;
      if (bracketCount === 0 && arrayStartIdx !== -1) {
        const candidateJson = content.substring(arrayStartIdx, i + 1);
        try {
          return JSON.parse(candidateJson);
        } catch {
          arrayStartIdx = -1;
        }
      }
    }
  }

return null;
}