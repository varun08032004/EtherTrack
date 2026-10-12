/**
 * ============================================================
 * ML INGESTION - FEATURE ENGINEERING
 * ============================================================
 * 
 * Feature extraction and transformation for ML models.
 * ============================================================
 */

import { MLModelInput, MLFeatureVector } from './mlTypes';

export interface FeatureExtractorConfig {
  useTFIDF: boolean;
  ngramRange: [number, number];
  maxFeatures: number;
  useSupplierFeatures: boolean;
  useUnitFeatures: boolean;
  useQuantityFeatures: boolean;
  useContextFeatures: boolean;
  useGeographyFeatures: boolean;
  useDocumentTypeFeatures: boolean;
}

export const DEFAULT_FEATURE_CONFIG: FeatureExtractorConfig = {
  useTFIDF: true,
  ngramRange: [1, 2],
  maxFeatures: 5000,
  useSupplierFeatures: true,
  useUnitFeatures: true,
  useQuantityFeatures: true,
  useContextFeatures: true,
  useGeographyFeatures: true,
  useDocumentTypeFeatures: true,
};

/**
 * Extract structured features from ML input
 */
export function extractStructuredFeatures(input: MLModelInput, config: FeatureExtractorConfig = DEFAULT_FEATURE_CONFIG): Record<string, unknown> {
  const features: Record<string, unknown> = {};
  
  // Quantity features
  if (config.useQuantityFeatures && input.quantity !== undefined) {
    features.quantity = input.quantity;
    features.logQuantity = Math.log(Math.max(1, input.quantity));
    features.quantityBucket = getQuantityBucket(input.quantity);
  }
  
  // Unit features (one-hot encoded)
  if (config.useUnitFeatures && input.unit) {
    features.unit = input.unit.toLowerCase();
    features.unitGroup = getUnitGroup(input.unit);
  }
  
  // Supplier features
  if (config.useSupplierFeatures && input.supplier) {
    features.supplier = input.supplier.toLowerCase();
    features.supplierType = classifySupplier(input.supplier);
    features.isKnownSupplier = isKnownSupplier(input.supplier);
  }
  
  // Document context features
  if (config.useContextFeatures && input.documentContext) {
    features.documentContextLength = input.documentContext.length;
    features.hasTableKeywords = /table|row|column|sheet|grid/.test(input.documentContext.toLowerCase());
    features.hasFinancialKeywords = /amount|total|subtotal|tax|gst|invoice|bill/.test(input.documentContext.toLowerCase());
  }
  
  // Geography features
  if (config.useGeographyFeatures && input.geography) {
    features.geography = input.geography.toUpperCase();
    features.isIndia = input.geography.toUpperCase() === 'IN';
    features.region = getRegion(input.geography);
  }
  
  // Document type features
  if (config.useDocumentTypeFeatures && input.documentType) {
    features.documentType = input.documentType;
    features.isStructured = ['CSV', 'XLSX', 'XLS', 'ERP_EXPORT'].includes(input.documentType);
    features.isDocument = ['PDF', 'IMAGE', 'SCANNED_PDF'].includes(input.documentType);
  }
  
  // Text-based features (for TF-IDF)
  features.textContent = buildTextContent(input);
  features.textLength = features.textContent.length;
  features.wordCount = features.textContent.split(/\s+/).filter(w => w.length > 0).length;
  
  return features;
}

/**
 * Build combined text content for TF-IDF vectorization
 */
export function buildTextContent(input: MLModelInput): string {
  const parts: string[] = [];
  
  if (input.description) parts.push(input.description);
  if (input.supplier) parts.push(input.supplier);
  if (input.documentContext) parts.push(input.documentContext);
  if (input.unit) parts.push(input.unit);
  if (input.documentType) parts.push(input.documentType);
  if (input.geography) parts.push(input.geography);
  if (input.rawText) parts.push(input.rawText);
  if (input.quantity !== undefined) parts.push(String(input.quantity));
  
  return parts.join(' ');
}

/**
 * Extract n-grams from text
 */
export function extractNgrams(text: string, range: [number, number] = [1, 2]): string[] {
  const tokens = text.toLowerCase().split(/\s+/).filter(t => t.length > 0);
  const ngrams: string[] = [];
  
  for (let n = range[0]; n <= range[1]; n++) {
    for (let i = 0; i <= tokens.length - n; i++) {
      ngrams.push(tokens.slice(i, i + n).join(' '));
    }
  }
  
  return ngrams;
}

/**
 * Get quantity bucket for binning
 */
function getQuantityBucket(quantity: number): string {
  if (quantity < 10) return 'tiny';
  if (quantity < 100) return 'small';
  if (quantity < 1000) return 'medium';
  if (quantity < 10000) return 'large';
  if (quantity < 100000) return 'xlarge';
  return 'huge';
}

/**
 * Get unit group for categorization
 */
function getUnitGroup(unit: string): string {
  const u = unit.toLowerCase();
  
  if (['kwh', 'mwh', 'gwh', 'kva', 'kvar', 'kvarh', 'kwhs'].includes(u)) return 'energy';
  if (['l', 'litre', 'liter', 'ltr', 'kl', 'kilolitre', 'kiloliter', 'ml', 'millilitre', 'milliliter', 'm3', 'm³', 'scm', 'nm3', 'nm³'].includes(u)) return 'volume';
  if (['kg', 'kilogram', 'kilograms', 'kgs', 't', 'tonne', 'tonnes', 'mt', 'lb', 'lbs', 'pound', 'pounds'].includes(u)) return 'mass';
  if (['km', 'kilometer', 'kilometre', 'm', 'meter', 'metre'].includes(u)) return 'distance';
  if (['hr', 'hour', 'hours', 'h'].includes(u)) return 'time';
  if (['tco2e', 'tco2', 'kgco2e', 'kg co2e'].includes(u)) return 'emissions';
  
  return 'other';
}

/**
 * Classify supplier type
 */
function classifySupplier(supplier: string): string {
  const s = supplier.toLowerCase();
  
  // Indian utilities
  if (['msedcl', 'tneb', 'bescom', 'kseb', 'dgvcl', 'mgvcl', 'pgvcl', 'uppcl', 'tsedco', 'apdcl', 'jvvnl', 'avvnl', 'jdvvnl'].includes(s)) {
    return 'indian_utility';
  }
  
  // Indian oil companies
  if (['iocl', 'bpcl', 'hpcl', 'gail', 'ongc', 'oil', 'mrl', 'cpl'].includes(s)) {
    return 'indian_oil';
  }
  
  // Gas utilities
  if (['igl', 'mgl', 'ggl', 'cggl', 'agp', 'tngl'].includes(s)) {
    return 'gas_utility';
  }
  
  // International
  if (['shell', 'bp', 'exxon', 'chevron', 'total', 'eni', 'repsol', 'equinor'].includes(s)) {
    return 'international_oil';
  }
  
  // Government
  if (s.includes('govt') || s.includes('government') || s.includes('municipal') || s.includes('corporation')) {
    return 'government';
  }
  
  return 'other';
}

/**
 * Check if supplier is known
 */
function isKnownSupplier(supplier: string): boolean {
  const knownSuppliers = [
    'msedcl', 'tneb', 'bescom', 'kseb', 'dgvcl', 'mgvcl', 'pgvcl', 'uppcl', 'tsedco', 'apdcl', 'jvvnl', 'avvnl', 'jdvvnl',
    'iocl', 'bpcl', 'hpcl', 'gail', 'ongc', 'oil', 'mrl', 'cpl',
    'igl', 'mgl', 'ggl', 'cggl', 'agp', 'tngl',
    'shell', 'bp', 'exxon', 'chevron', 'total', 'eni', 'repsol', 'equinor',
  ];
  
  return knownSuppliers.includes(supplier.toLowerCase());
}

/**
 * Get region from geography code
 */
function getRegion(geography: string): string {
  const geo = geography.toUpperCase();
  
  if (geo === 'IN') return 'india';
  if (['US', 'CA', 'MX'].includes(geo)) return 'north_america';
  if (['GB', 'DE', 'FR', 'IT', 'ES', 'NL', 'BE', 'AT', 'CH', 'SE', 'NO', 'DK', 'FI', 'PL', 'CZ', 'HU', 'RO', 'BG', 'HR', 'SI', 'SK', 'LT', 'LV', 'EE', 'IE', 'PT', 'GR', 'CY', 'MT', 'LU'].includes(geo)) return 'europe';
  if (['CN', 'JP', 'KR', 'SG', 'HK', 'TW', 'AU', 'NZ', 'IN', 'ID', 'MY', 'TH', 'VN', 'PH', 'BD', 'PK', 'LK', 'MM', 'KH', 'LA', 'MN'].includes(geo)) return 'asia_pacific';
  if (['BR', 'AR', 'CL', 'CO', 'PE', 'EC', 'UY', 'PY', 'BO', 'VE', 'GY', 'SR', 'GF'].includes(geo)) return 'south_america';
  if (['ZA', 'NG', 'KE', 'EG', 'MA', 'GH', 'TZ', 'DZ', 'ET', 'UG', 'CM', 'CI', 'SN', 'BF', 'ML', 'MW', 'ZM', 'ZW', 'BW', 'NA', 'MZ', 'AO'].includes(geo)) return 'africa';
  if (['AE', 'SA', 'QA', 'KW', 'BH', 'OM', 'JO', 'LB', 'IL', 'TR', 'IR', 'IQ', 'SY', 'YE', 'PS'].includes(geo)) return 'middle_east';
  
  return 'other';
}

/**
 * Feature hashing for large-scale sparse features
 */
export function featureHash(
  features: Record<string, unknown>,
  numBuckets: number = 10000
): Float32Array {
  const vector = new Float32Array(numBuckets);
  
  for (const [key, value] of Object.entries(features)) {
    const hash = hashString(key);
    const bucket = hash % numBuckets;
    
    if (typeof value === 'number') {
      vector[bucket] += value;
    } else if (typeof value === 'string') {
      vector[bucket] += 1;
    } else if (typeof value === 'boolean') {
      vector[bucket] += value ? 1 : 0;
    }
  }
  
  return vector;
}

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return Math.abs(hash);
}

/**
 * Normalize features (min-max or z-score)
 */
export function normalizeFeatures(
  features: Float32Array,
  mean?: Float32Array,
  std?: Float32Array
): Float32Array {
  const normalized = new Float32Array(features.length);
  
  if (mean && std) {
    // Z-score normalization
    for (let i = 0; i < features.length; i++) {
      normalized[i] = std[i] > 0 ? (features[i] - mean[i]) / std[i] : 0;
    }
  } else {
    // Min-max normalization
    let min = Infinity;
    let max = -Infinity;
    for (let i = 0; i < features.length; i++) {
      min = Math.min(min, features[i]);
      max = Math.max(max, features[i]);
    }
    
    if (max > min) {
      for (let i = 0; i < features.length; i++) {
        normalized[i] = (features[i] - min) / (max - min);
      }
    }
  }
  
  return normalized;
}