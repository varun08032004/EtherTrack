import {
  AIExtractedActivity,
  ReconstructedActivity,
  ExtractedField,
  DocumentClassificationResult,
  AIExtractionContext,
  ExtractionMethod,
} from './types';
import { extractIndiaSpecificFields } from './indiaDocumentIntelligence';

const UNIT_ALIASES: Record<string, string[]> = {
  kwh: ['kwh', 'kwhr', 'kwhs', 'units', 'unit', 'electricity units', 'energy units'],
  kva: ['kva', 'kvar', 'kva h', 'kvarh'],
  kw: ['kw', 'kilowatt', 'kilowatts'],
  mwh: ['mwh', 'megawatt hour', 'megawatt hours'],
  gwh: ['gwh', 'gigawatt hour'],
  l: ['l', 'litre', 'liter', 'litres', 'liters', 'lts', 'ltr'],
  kl: ['kl', 'kilolitre', 'kiloliter', 'kilo litre', 'kilo liter'],
  ml: ['ml', 'millilitre', 'milliliter'],
  m3: ['m3', 'm³', 'cubic meter', 'cubic metre', 'cu m', 'cum', 'scm', 'scmh', 'nm3', 'nm³'],
  kg: ['kg', 'kilogram', 'kilograms', 'kgs'],
  t: ['t', 'tonne', 'tonnes', 'mt', 'metric ton', 'metric tons'],
  lb: ['lb', 'lbs', 'pound', 'pounds'],
  km: ['km', 'kilometer', 'kilometre', 'kilometers', 'kilometres'],
  m: ['m', 'meter', 'metre', 'meters', 'metres'],
  hr: ['hr', 'hrs', 'hour', 'hours', 'h'],
  day: ['day', 'days', 'd'],
  month: ['month', 'months', 'mon', 'mth'],
  year: ['year', 'years', 'yr', 'yrs'],
  tco2e: ['tco2e', 'tco₂e', 'tonnes co2e', 'tonnes co₂e', 'metric tons co2e'],
  kgco2e: ['kgco2e', 'kgco₂e', 'kg co2e', 'kg co₂e'],
};

const QUANTITY_PATTERNS = [
  /(\d{1,3}(?:[,\s]\d{3})*(?:\.\d+)?)\s*([a-zA-Zµ%°\/]+.*?)\s*$/,
  /(?:quantity|qty|amount|consumption|usage|value|volume)[\s:]*(\d{1,3}(?:[,\s]\d{3})*(?:\.\d+)?)/gi,
  /(\d{1,3}(?:[,\s]\d{3})*(?:\.\d+)?)\s*(?:litres?|liters?|kl|ml|kwh|mwh|gwh|kg|tonnes?|mt|km|m3|scm|nm3)/gi,
];

const DATE_PATTERNS = [
  /\b(\d{4}[-\/]\d{2}[-\/]\d{2})\b/g,
  /\b(\d{2}[-\/]\d{2}[-\/]\d{4})\b/g,
  /\b(\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{4})\b/gi,
  /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{4}\b/gi,
  /\b(\d{4})\b/g,
];

const INDIAN_NUMBER_PATTERN = /(\d{1,2}(?:,\d{2})*(?:,\d{3})*(?:\.\d+)?)/g;

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[_\-\.\/\\\(\)\[\]\{\}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractQuantitiesWithUnits(text: string): Array<{ quantity: string; unit: string; confidence: number; rawText: string }> {
  const results: Array<{ quantity: string; unit: string; confidence: number; rawText: string }> = [];
  const normalized = normalizeText(text);

  for (const pattern of QUANTITY_PATTERNS) {
    let match;
    while ((match = pattern.exec(text)) !== null) {
      const fullMatch = match[0];
      const quantityStr = match[1];
      let unitStr = match[2] || '';

      if (!unitStr) {
        const unitMatch = fullMatch.match(/([a-zA-Zµ%°\/]+)$/);
        if (unitMatch) unitStr = unitMatch[1];
      }

      const normalizedUnit = normalizeUnit(unitStr);
      if (normalizedUnit) {
        const quantity = parseIndianNumber(quantityStr);
        if (quantity !== null && quantity > 0) {
          results.push({
            quantity: quantity.toString(),
            unit: normalizedUnit,
            confidence: 0.85,
            rawText: fullMatch,
          });
        }
      }
    }
  }

  return deduplicateQuantities(results);
}

function parseIndianNumber(str: string): number | null {
  const cleaned = str.replace(/[,\s]/g, '');
  const num = parseFloat(cleaned);
  return isNaN(num) ? null : num;
}

function normalizeUnit(unit: string): string | null {
  if (!unit) return null;
  const normalized = unit.trim().toLowerCase();
  
  for (const [canonical, aliases] of Object.entries(UNIT_ALIASES)) {
    if (aliases.some(a => normalized.includes(a))) {
      return canonical;
    }
  }
  
  return null;
}

function deduplicateQuantities(items: Array<{ quantity: string; unit: string; confidence: number; rawText: string }>) {
  const seen = new Set<string>();
  return items.filter(item => {
    const key = `${item.quantity}|${item.unit}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function extractDates(text: string): Array<{ date: string; format: string; confidence: number; rawText: string }> {
  const results: Array<{ date: string; format: string; confidence: number; rawText: string }> = [];

  for (const pattern of DATE_PATTERNS) {
    let match;
    while ((match = pattern.exec(text)) !== null) {
      const raw = match[0];
      const parsed = parseDate(raw);
      if (parsed) {
        results.push({
          date: parsed.iso,
          format: parsed.format,
          confidence: parsed.confidence,
          rawText: raw,
        });
      }
    }
  }

  return deduplicateDates(results);
}

function parseDate(raw: string): { iso: string; format: string; confidence: number } | null {
  const normalized = raw.trim().toLowerCase();

  // ISO format
  if (/^\d{4}-\d{2}-\d{2}$/.test(normalized)) {
    return { iso: normalized, format: 'YYYY-MM-DD', confidence: 1.0 };
  }

  // DD/MM/YYYY or DD-MM-YYYY
  let match = normalized.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (match) {
    const day = parseInt(match[1], 10);
    const month = parseInt(match[2], 10);
    const year = parseInt(match[3], 10);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      return {
        iso: `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`,
        format: 'DD/MM/YYYY',
        confidence: day > 12 ? 0.95 : 0.7,
      };
    }
  }

  // MM/DD/YYYY or MM-DD-YYYY
  match = normalized.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (match) {
    const month = parseInt(match[1], 10);
    const day = parseInt(match[2], 10);
    const year = parseInt(match[3], 10);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      return {
        iso: `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`,
        format: 'MM/DD/YYYY',
        confidence: day > 12 ? 0.95 : 0.7,
      };
    }
  }

  // DD MMM YYYY
  match = normalized.match(/^(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{4})$/i);
  if (match) {
    const day = parseInt(match[1], 10);
    const monthStr = match[2].toLowerCase().substring(0, 3);
    const year = parseInt(match[3], 10);
    const month = monthNameToNumber(monthStr);
    if (month && day >= 1 && day <= 31) {
      return {
        iso: `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`,
        format: 'DD MMM YYYY',
        confidence: 0.95,
      };
    }
  }

  // MMM YYYY
  match = normalized.match(/^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{4})$/i);
  if (match) {
    const monthStr = match[1].toLowerCase().substring(0, 3);
    const year = parseInt(match[2], 10);
    const month = monthNameToNumber(monthStr);
    if (month) {
      return {
        iso: `${year}-${month.toString().padStart(2, '0')}-01`,
        format: 'MMM YYYY',
        confidence: 0.8,
      };
    }
  }

  // YYYY only
  if (/^\d{4}$/.test(normalized)) {
    const year = parseInt(normalized, 10);
    if (year >= 1900 && year <= 2030) {
      return { iso: `${year}-01-01`, format: 'YYYY', confidence: 0.6 };
    }
  }

  return null;
}

function monthNameToNumber(name: string): number | null {
  const months: Record<string, number> = {
    jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
    jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
  };
  return months[name.substring(0, 3)] || null;
}

function deduplicateDates(items: Array<{ date: string; format: string; confidence: number; rawText: string }>) {
  const seen = new Set<string>();
  return items.filter(item => {
    if (seen.has(item.date)) return false;
    seen.add(item.date);
    return true;
  });
}

function extractReportedEmissions(text: string): Array<{ value: string; unit: string; confidence: number; rawText: string }> {
  const results: Array<{ value: string; unit: string; confidence: number; rawText: string }> = [];
  const patterns = [
    /(?:co2e|carbon\s+(?:footprint|emissions?))[\s:]*(\d{1,3}(?:[,\s]\d{3})*(?:\.\d+)?)\s*(tco2e|tco₂e|kgco2e|kgco₂e|tonnes?\s+co2e|kg\s+co2e)/gi,
    /(?:emissions?|carbon)[\s:]*(\d{1,3}(?:[,\s]\d{3})*(?:\.\d+)?)\s*(tco2e|tco₂e|kgco2e|kgco₂e)/gi,
  ];

  for (const pattern of patterns) {
    let match;
    while ((match = pattern.exec(text)) !== null) {
      results.push({
        value: parseIndianNumber(match[1])?.toString() || match[1],
        unit: match[2].toLowerCase().replace(/\s+/g, ''),
        confidence: 0.9,
        rawText: match[0],
      });
    }
  }

  return results;
}

function extractSupplierInfo(text: string): { name?: string; gstin?: string; pan?: string; confidence: number } {
  const gstinMatch = text.match(/\b([0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1})\b/);
  const panMatch = text.match(/\b([A-Z]{5}[0-9]{4}[A-Z]{1})\b/);

  const knownSuppliers = [
    'indian oil', 'iocl', 'bharat petroleum', 'bpcl', 'hindustan petroleum', 'hpcl',
    'reliance', 'essar', 'shell', 'bp', 'ongc', 'gail', 'oil india',
    'tata power', 'adani', 'torrent power', 'cesc', 'bescom', 'mahadiscom',
  ];

  let supplierName: string | undefined;
  for (const supplier of knownSuppliers) {
    if (text.toLowerCase().includes(supplier)) {
      supplierName = supplier;
      break;
    }
  }

  return {
    name: supplierName,
    gstin: gstinMatch?.[1],
    pan: panMatch?.[1],
    confidence: supplierName ? 0.9 : gstinMatch ? 0.8 : 0.3,
  };
}

function extractGeography(text: string): { country?: string; state?: string; city?: string; confidence: number } {
  const indianStates = [
    'maharashtra', 'gujarat', 'tamil nadu', 'karnataka', 'uttar pradesh',
    'west bengal', 'rajasthan', 'andhra pradesh', 'telangana', 'madhya pradesh',
    'kerala', 'odisha', 'bihar', 'punjab', 'haryana', 'delhi', 'chhattisgarh',
    'jharkhand', 'assam', 'uttarakhand', 'himachal pradesh', 'goa', 'tripura',
    'manipur', 'meghalaya', 'nagaland', 'mizoram', 'arunachal pradesh', 'sikkim',
  ];

  const majorCities = [
    'mumbai', 'delhi', 'bangalore', 'hyderabad', 'chennai', 'kolkata',
    'pune', 'ahmedabad', 'surat', 'jaipur', 'lucknow', 'kanpur', 'nagpur',
    'indore', 'thane', 'bhopal', 'visakhapatnam', 'pimpri', 'patna', 'vadodara',
    'ghaziabad', 'ludhiana', 'agra', 'nashik', 'faridabad', 'meerut', 'rajkot',
    'kalyan', 'vasai', 'varanasi', 'srinagar', 'aurangabad', 'dhanbad', 'amritsar',
    'navi mumbai', 'allahabad', 'ranchi', 'howrah', 'coimbatore', 'jabalpur',
    'gwalior', 'vijayawada', 'jodhpur', 'madurai', 'raipur', 'kota', 'guwahati',
    'chandigarh', 'solapur', 'hubli', 'tiruchirappalli', 'bareilly', 'mysore',
    'trivandrum', 'bhubaneswar', 'salem', 'mira', 'warangal', 'guntur', 'bhiwandi',
    'saharanpur', 'gorakhpur', 'bikaner', 'amravati', 'noida', 'jamshedpur',
    'bhilai', 'cuttack', 'kochi', 'bhavnagar', 'dehradun', 'durgapur', 'asansol',
    'rourkela', 'nanded', 'kolhapur', 'ajmer', 'akola', 'gulbarga',
    'jamnagar', 'uttam nagar', 'sangli', 'latur', 'dhule', 'ahmednagar',
    'kurnool', 'rajahmundry', 'bokaro', 'south dumdum', 'bellary', 'patiala',
    'gaya', 'bhagalpur', 'muzaffarpur', 'rohtak', 'shillong', 'panipat', 'durg',
    'imphal', 'siliguri', 'hapur', 'ambala', 'bathinda', 'kakinada', 'nizamabad',
    'kozhikode', 'ratlam', 'khandwa', 'davangere', 'bharuch', 'anantapur', 'ichalkaranji',
    'ujjain', 'sangli miraj', 'tumkur', 'belgaum', 'malegaon', 'panvel', 'bidar',
    'hospet', 'gandhidham', 'nadiad', 'sawai madhopur', 'eluru', 'tenali', 'nandyal',
    'vellore', 'sagar', 'ambattur', 'avadi', 'tiruvottiyur', 'tiruppur', 'moradabad',
    'ulhasnagar', 'dahanu', 'darbhanga', 'panchkula', 'kharagpur', 'nagercoil',
    'bhusawal', 'ongole', 'pondicherry', 'sikar', 'thanjavur', 'rae bareli',
    'jhansi', 'parbhani', 'bharatpur', 'hajipur', 'haldwani', 'chhindwara',
    'bhimavaram', 'gandhinagar', 'alwar', 'gondia', 'santipur', 'habra', 'mathura',
    'dharwad', 'pali', 'bijnor', 'sitapur', 'karawal nagar', 'beawar', 'panihati',
    'kharar', 'damoh', 'barasat', 'uttarpara', 'morena', 'amroha', 'ankleshwar',
    'nandyal', 'shimla', 'bharatpur', 'hindupur', 'sambalpur', 'fazilka', 'janjgir',
    'sultanpur', 'satna', 'dibrugarh', 'veraval', 'bathinda', 'jalgaon', 'sasaram',
    'pudukkottai', 'nandurbar', 'alipurduar', 'bongaigaon', 'raiganj', 'koraon',
    'nagar', 'lakhimpur', 'gondia', 'hindupur', 'khargone', 'baran', 'ganganagar',
    'damoh', 'nawada', 'purulia', 'jharsuguda', 'karauli', 'budaun', 'bahraich',
    'mainpuri', 'banda', 'balasore', 'buxar', 'moga', 'hindaun', 'fatehpur',
    'deoria', 'mahbubnagar', 'godhra', 'mahasamund', 'katihar', 'saharsa',
    'suryapet', 'sidhi', 'mahasamund', 'yavatmal', 'palanpur', 'navsari', 'botad',
    'ambikapur', 'raiganj', 'seoni', 'seoni', 'shahdol', 'mahasamund', 'khurja',
  ];

  const normalized = text.toLowerCase();
  let state: string | undefined;
  let city: string | undefined;

  for (const s of indianStates) {
    if (normalized.includes(s)) {
      state = s;
      break;
    }
  }

  for (const c of majorCities) {
    if (normalized.includes(c)) {
      city = c;
      break;
    }
  }

  return {
    country: 'India',
    state,
    city,
    confidence: (state ? 0.8 : 0) + (city ? 0.7 : 0),
  };
}

export async function extractCarbonActivities(
  textContent: string,
  tables: unknown[],
  classification: DocumentClassificationResult,
  context: AIExtractionContext
): Promise<{ activities: AIExtractedActivity[] }> {
  const activities: AIExtractedActivity[] = [];

  // Extract quantities with units
  const quantities = extractQuantitiesWithUnits(textContent);

  // Extract dates
  const dates = extractDates(textContent);

  // Extract reported emissions
  const reportedEmissions = extractReportedEmissions(textContent);

  // Extract supplier info
  const supplierInfo = extractSupplierInfo(textContent);

  // Extract geography
  const geography = extractGeography(textContent);

  // Extract scope/category
  const scopeCategory = extractScopeCategory(textContent);

  // Extract India-specific fields
  const indiaFields = extractIndiaSpecificFields(textContent, classification.documentType);

  // Build activities from extracted data
  for (let i = 0; i < quantities.length; i++) {
    const q = quantities[i];
    const date = dates[i] || dates[0];
    const reportedEmission = reportedEmissions[i];

    const activityId = `extracted-${i}-${Date.now()}`;

    const reconstructed: ReconstructedActivity = {
      fields: {
        activityType: {
          value: '',
          confidence: 0,
          source: { rawText: q.rawText, extractionMethod: 'AI' },
          extractionMethod: 'AI',
          normalized: false,
        },
        quantity: {
          value: q.quantity,
          confidence: q.confidence,
          source: { rawText: q.rawText, extractionMethod: 'AI' },
          extractionMethod: 'AI',
          normalized: false,
        },
        unit: {
          value: q.unit,
          confidence: q.confidence,
          source: { rawText: q.rawText, extractionMethod: 'AI' },
          extractionMethod: 'AI',
          normalized: false,
        },
        activityDate: date ? {
          value: date.date,
          confidence: date.confidence,
          source: { rawText: date.rawText, extractionMethod: 'AI' },
          extractionMethod: 'AI',
          normalized: false,
        } : undefined,
        geography: geography.country ? {
          value: geography.country,
          confidence: geography.confidence,
          source: { rawText: textContent, extractionMethod: 'AI' },
          extractionMethod: 'AI',
          normalized: false,
        } : undefined,
        region: geography.state ? {
          value: geography.state,
          confidence: geography.confidence,
          source: { rawText: textContent, extractionMethod: 'AI' },
          extractionMethod: 'AI',
          normalized: false,
        } : undefined,
        city: geography.city ? {
          value: geography.city,
          confidence: geography.confidence,
          source: { rawText: textContent, extractionMethod: 'AI' },
          extractionMethod: 'AI',
          normalized: false,
        } : undefined,
        scope: scopeCategory.scope ? {
          value: scopeCategory.scope,
          confidence: scopeCategory.confidence,
          source: { rawText: textContent, extractionMethod: 'AI' },
          extractionMethod: 'AI',
          normalized: false,
        } : undefined,
        category: scopeCategory.category ? {
          value: scopeCategory.category,
          confidence: scopeCategory.confidence,
          source: { rawText: textContent, extractionMethod: 'AI' },
          extractionMethod: 'AI',
          normalized: false,
        } : undefined,
        reportedCo2e: reportedEmission ? {
          value: reportedEmission.value,
          confidence: reportedEmission.confidence,
          source: { rawText: reportedEmission.rawText, extractionMethod: 'AI' },
          extractionMethod: 'AI',
          normalized: false,
        } : undefined,
        supplier: supplierInfo.name ? {
          value: supplierInfo.name,
          confidence: supplierInfo.confidence,
          source: { rawText: textContent, extractionMethod: 'AI' },
          extractionMethod: 'AI',
          normalized: false,
        } : undefined,
      },
      completenessScore: 0.5,
      missingRequiredFields: ['activityType'],
      derivations: [],
      readyForCalculation: false,
    };

    // Try to infer activity type from unit and context
    const activityType = inferActivityType(q.unit, textContent, classification.documentType);
    reconstructed.fields.activityType = {
      value: activityType.type,
      confidence: activityType.confidence,
      source: { rawText: textContent.substring(0, 500), extractionMethod: 'AI' },
      extractionMethod: 'AI',
      normalized: false,
      normalizationDetails: `Classified as ${activityType.type} (${activityType.confidence * 100}% confidence)`,
    };

    reconstructed.completenessScore = calculateCompleteness(reconstructed);
    reconstructed.missingRequiredFields = getMissingFields(reconstructed);
    reconstructed.readyForCalculation = reconstructed.missingRequiredFields.length === 0 &&
      !!reconstructed.fields.quantity && !!reconstructed.fields.unit &&
      !!reconstructed.fields.activityType;

    const activity: AIExtractedActivity = {
      activityId: `semantic-${i}-${Date.now()}`,
      reconstructedActivity: reconstructed,
      documentProvenance: {
        documentId: '',
        rawTextSnippet: textContent.substring(0, 500),
      },
      confidence: {
        documentClassification: classification.confidence,
        textExtraction: 0.7,
        quantityExtraction: q.confidence,
        unitDetection: q.confidence,
        activityClassification: activityType.confidence,
        temporalResolution: date?.confidence || 0.3,
        geographyResolution: geography.confidence,
        hierarchyResolution: 0.3,
        overall: 0,
        confidenceBand: 'REVIEW_RECOMMENDED',
        criticalFieldWeights: {},
      },
      classification: {
        activityType: activityType.type,
        scope: scopeCategory.scope || 1,
        category: scopeCategory.category || '',
        confidence: activityType.confidence,
        alternatives: [],
      },
      anomalies: [],
    };

    activities.push(activity);
  }

  // Also try to extract from tables if available
  if (tables && tables.length > 0) {
    const tableActivities = extractFromTables(tables, classification, context);
    activities.push(...tableActivities);
  }

  return { activities };
}

function inferActivityType(
  unit: string,
  textContent: string,
  documentType: import('./types').DocumentType
): { type: string; confidence: number } {
  const normalized = textContent.toLowerCase();

  // Fuel types
  if (normalized.includes('diesel') || normalized.includes('hsd') || normalized.includes('high speed diesel')) {
    return { type: 'DIESEL_COMBUSTION', confidence: 0.95 };
  }
  if (normalized.includes('petrol') || normalized.includes('gasoline') || normalized.includes('motor spirit')) {
    return { type: 'PETROL_COMBUSTION', confidence: 0.95 };
  }
  if (normalized.includes('lpg') || normalized.includes('liquefied petroleum gas')) {
    return { type: 'LPG_COMBUSTION', confidence: 0.95 };
  }
  if (normalized.includes('cng') || normalized.includes('compressed natural gas')) {
    return { type: 'CNG_COMBUSTION', confidence: 0.95 };
  }
  if (normalized.includes('png') || normalized.includes('piped natural gas')) {
    return { type: 'NATURAL_GAS_COMBUSTION', confidence: 0.95 };
  }
  if (normalized.includes('furnace oil') || normalized.includes('fuel oil') || normalized.includes('hfo') || normalized.includes('lfo')) {
    return { type: 'FUEL_OIL_COMBUSTION', confidence: 0.9 };
  }
  if (normalized.includes('coal') || normalized.includes('lignite') || normalized.includes('bituminous')) {
    return { type: 'COAL_COMBUSTION', confidence: 0.9 };
  }
  if (normalized.includes('biomass') || normalized.includes('briquette') || normalized.includes('bagasse') || normalized.includes('rice husk')) {
    return { type: 'BIOMASS_COMBUSTION', confidence: 0.9 };
  }
  if (normalized.includes('natural gas') || normalized.includes('ng ') || normalized.includes(' cng') || normalized.includes(' cng ')) {
    return { type: 'NATURAL_GAS_COMBUSTION', confidence: 0.9 };
  }

  // Electricity
  if (unit === 'kwh' || unit === 'mwh' || unit === 'gwh' || unit === 'kva' || unit === 'kw') {
    if (normalized.includes('renewable') || normalized.includes('solar') || normalized.includes('wind') || normalized.includes('hydro')) {
      return { type: 'GRID_ELECTRICITY_RENEWABLE', confidence: 0.85 };
    }
    return { type: 'GRID_ELECTRICITY', confidence: 0.9 };
  }

  // Transport
  if (normalized.includes('freight') || normalized.includes('transport') || normalized.includes('logistics') || normalized.includes('shipping')) {
    return { type: 'ROAD_FREIGHT', confidence: 0.75 };
  }

  // Waste
  if (normalized.includes('waste') || normalized.includes('landfill') || normalized.includes('incineration')) {
    return { type: 'WASTE_DISPOSAL', confidence: 0.8 };
  }

  // Water
  if (unit === 'm3' || unit === 'kl' || unit === 'l') {
    if (normalized.includes('water')) {
      return { type: 'WATER_SUPPLY', confidence: 0.8 };
    }
  }

  // Refrigerants
  if (normalized.includes('refrigerant') || normalized.includes('r22') || normalized.includes('r410a') || normalized.includes('r32') || normalized.includes('r134a')) {
    return { type: 'REFRIGERANT_LEAKAGE', confidence: 0.9 };
  }

  // Default based on document type
  switch (documentType) {
    case 'ELECTRICITY_BILL':
      return { type: 'GRID_ELECTRICITY', confidence: 0.7 };
    case 'FUEL_INVOICE':
      return { type: 'DIESEL_COMBUSTION', confidence: 0.6 };
    case 'TRANSPORT_DOCUMENT':
    case 'FREIGHT_INVOICE':
      return { type: 'ROAD_FREIGHT', confidence: 0.7 };
    case 'WASTE_MANIFEST':
      return { type: 'WASTE_DISPOSAL', confidence: 0.7 };
    default:
      return { type: 'UNKNOWN_ACTIVITY', confidence: 0.1 };
  }
}

function calculateCompleteness(reconstructed: ReconstructedActivity): number {
  const requiredFields = ['activityType', 'quantity', 'unit', 'activityDate'];
  let present = 0;
  for (const field of requiredFields) {
    if (reconstructed.fields[field as keyof typeof reconstructed.fields]) present++;
  }
  return present / requiredFields.length;
}

function getMissingFields(reconstructed: ReconstructedActivity): string[] {
  const requiredFields = ['activityType', 'quantity', 'unit', 'activityDate'];
  return requiredFields.filter(field => !reconstructed.fields[field as keyof typeof reconstructed.fields]);
}

function extractFromTables(
  tables: unknown[],
  classification: DocumentClassificationResult,
  context: AIExtractionContext
): AIExtractedActivity[] {
  // Placeholder for table extraction logic
  // Would parse table structures for line items
  return [];
}

export { extractQuantitiesWithUnits, extractDates, extractReportedEmissions, extractSupplierInfo, extractGeography, extractScopeCategory, inferActivityType };