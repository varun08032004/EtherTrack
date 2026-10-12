import { v4 as uuidv4 } from 'uuid';
import { createHash } from 'crypto';

export interface StressRecord {
  rowNumber: number;
  sheetName: string;
  rawData: Record<string, any>;
  expectedStatus: 'CLEAN' | 'UNIT_VARIATION' | 'DATE_VARIATION' | 'DUPLICATE' | 'REVIEW_REQUIRED' | 'MALFORMED' | 'ADVERSARIAL';
  expectedActivityType?: string;
  expectedQuantity?: number;
  expectedUnit?: string;
  duplicateGroup?: string;
}

export interface BenchmarkConfig {
  organizationId: string;
  userId: string;
  targetRows: number;
  cleanRatio: number;
  unitVariationRatio: number;
  dateVariationRatio: number;
  duplicateRatio: number;
  reviewRequiredRatio: number;
  malformedRatio: number;
  adversarialRatio: number;
}

const BENCHMARK_ORG_ID = '00000000-0000-0000-0000-000000000001';
const BENCHMARK_USER_ID = '00000000-0000-0000-0000-000000000002';

const ACTIVITY_TEMPLATES = {
  scope1: [
    { type: 'diesel', canonical: 'DIESEL_COMBUSTION', scope: 1, category: 'Stationary Combustion', units: ['L', 'kL', 'mL'], facilities: ['Chennai Plant', 'Mumbai Refinery', 'Delhi Depot'] },
    { type: 'petrol', canonical: 'PETROL_COMBUSTION', scope: 1, category: 'Stationary Combustion', units: ['L', 'kL'], facilities: ['Gurgaon Plant', 'Noida Facility'] },
    { type: 'lpg', canonical: 'LPG_COMBUSTION', scope: 1, category: 'Stationary Combustion', units: ['kg', 'cylinder'], facilities: ['Chennai Kitchen', 'Mumbai Canteen', 'Delhi Hostel'] },
    { type: 'natural_gas', canonical: 'NATURAL_GAS_COMBUSTION', scope: 1, category: 'Stationary Combustion', units: ['SCM', 'Nm3', 'm3'], facilities: ['Gujarat Plant', 'Delhi Factory', 'Mumbai Plant'] },
    { type: 'refrigerant_r410a', canonical: 'REFRIGERANT_R410A', scope: 1, category: 'Fugitive Emissions', units: ['kg'], facilities: ['Mumbai DC', 'Delhi Office', 'Bangalore Plant'] },
    { type: 'refrigerant_r32', canonical: 'REFRIGERANT_R32', scope: 1, category: 'Fugitive Emissions', units: ['kg'], facilities: ['Bangalore DC'] },
    { type: 'refrigerant_r134a', canonical: 'REFRIGERANT_R134A', scope: 1, category: 'Fugitive Emissions', units: ['kg'], facilities: ['Chennai Plant'] },
    { type: 'refrigerant_r22', canonical: 'REFRIGERANT_R22', scope: 1, category: 'Fugitive Emissions', units: ['kg'], facilities: ['Mumbai DC'] },
  ],
  scope2: [
    { type: 'electricity', canonical: 'GRID_ELECTRICITY', scope: 2, category: 'Purchased Electricity', units: ['kWh', 'MWh', 'GWh', 'Wh', 'units'], facilities: ['Pune Plant', 'Mumbai HQ', 'Bangalore DC', 'Kochi Plant', 'Chennai Facility'] },
    { type: 'renewable_electricity', canonical: 'GRID_ELECTRICITY_RENEWABLE', scope: 2, category: 'Purchased Electricity', units: ['kWh', 'MWh'], facilities: ['Hyderabad Solar', 'Rajasthan Wind'] },
    { type: 'steam', canonical: 'PURCHASED_STEAM', scope: 2, category: 'Purchased Steam', units: ['tonne', 'kg', 'MWh'], facilities: ['Pune Factory', 'Chennai Plant', 'Mumbai Facility'] },
  ],
  scope3: [
    { type: 'freight', canonical: 'UPSTREAM_TRANSPORT', scope: 3, category: 'Upstream Transportation', units: ['tkm'], facilities: ['Pune Plant', 'Bangalore Warehouse', 'Chennai Port', 'Hyderabad Hub'] },
    { type: 'business_travel', canonical: 'BUSINESS_TRAVEL_AIR', scope: 3, category: 'Business Travel', units: ['pkm'], facilities: ['Mumbai to Delhi', 'Mumbai to Dubai', 'Mumbai to London', 'Bangalore to Chennai'] },
    { type: 'waste', canonical: 'WASTE_DISPOSAL', scope: 3, category: 'Waste Treatment', units: ['tonne', 'kg'], facilities: ['Pune', 'Mumbai', 'Bangalore', 'Chennai', 'Gujarat'] },
    { type: 'employee_commuting', canonical: 'EMPLOYEE_COMMUTING', scope: 3, category: 'Employee Commuting', units: ['pkm'], facilities: ['Pune Office', 'Bangalore Office', 'Mumbai Office'] },
  ],
};

const DATE_FORMATS = [
  'YYYY-MM-DD',
  'DD/MM/YYYY',
  'DD-MM-YYYY',
  'MM/DD/YYYY',
  'DD MMM YYYY',
  'MMM DD, YYYY',
];

const UNIT_VARIATIONS: Record<string, string[]> = {
  'kWh': ['kWh', 'MWh', 'GWh', 'Wh', 'units'],
  'L': ['L', 'kL', 'mL', 'drum'],
  'kg': ['kg', 't', 'cylinder'],
  'SCM': ['SCM', 'Nm3', 'm3'],
  'shipment': ['shipment', 'shipments'],
  'tkm': ['tkm', 'tonne-km', 'tonne-kilometer', 'tonne-kilometre'],
  'pkm': ['pkm'],
  'kg': ['kg', 't', 'cylinder'],
  'SCM': ['SCM', 'Nm3', 'm3'],
  'tonne': ['tonne', 'kg'],
  'MWh': ['MWh', 'kWh'],
};

const MOCK_SUPPLIERS = {
  electricity: ['MSEDCL', 'TATA Power', 'BESCOM', 'KSEB', 'CESCO', 'Adani Electricity', 'Torrent Power'],
  diesel: ['IOCL', 'BPCL', 'HPCL', 'Shell'],
  petrol: ['IOCL', 'BPCL', 'Shell'],
  lpg: ['IOCL', 'BPCL', 'HPCL'],
  natural_gas: ['GAIL', 'IGL', 'MGL'],
  refrigerant: ['CoolTech Services', 'Arctic Cooling', 'Frost Systems'],
  freight: ['Blue Dart Express Ltd', 'Delhivery', 'VRL Logistics', 'Gati Ltd'],
  travel: ['Air India', 'Emirates', 'British Airways', 'IndiGo'],
  waste: ['Hazardous Waste Management Ltd', 'Eco Waste Solutions', 'Green Earth Recycling', 'Clean Water Treatment', 'Industrial Waste Co'],
  goods: ['Office Supplies Co', 'IT Hardware Ltd', 'Global Services Inc'],
  steam: ['Thermax Ltd', 'Forbes Marshall', 'Spirax Sarco'],
};

function randomChoice<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function randomFloat(min: number, max: number, decimals = 2): number {
  const val = Math.random() * (max - min) + min;
  return Math.round(val * Math.pow(10, decimals)) / Math.pow(10, decimals);
}

function formatDate(date: Date, format: string): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthName = monthNames[date.getMonth()];

  switch (format) {
    case 'YYYY-MM-DD': return `${year}-${month}-${day}`;
    case 'DD/MM/YYYY': return `${day}/${month}/${year}`;
    case 'DD-MM-YYYY': return `${day}-${month}-${year}`;
    case 'MM/DD/YYYY': return `${month}/${day}/${year}`;
    case 'DD MMM YYYY': return `${day} ${monthName} ${year}`;
    case 'MMM DD, YYYY': return `${monthName} ${date.getDate()}, ${year}`;
    default: return `${year}-${month}-${day}`;
  }
}

function generateBaseRecord(template: any, index: number): Record<string, any> {
  const quantity = randomFloat(100, 50000);
  const unit = randomChoice(template.units);
  const date = new Date(2024, randomInt(0, 11), randomInt(1, 28));
  const dateFormat = randomChoice(DATE_FORMATS);
  const supplier = randomChoice(MOCK_SUPPLIERS[template.type as keyof typeof MOCK_SUPPLIERS] || ['Unknown Supplier']);
  const facility = randomChoice(template.facilities);

  const baseRecord: Record<string, any> = {
    activity: template.type,
    quantity: quantity,
    unit: unit,
    date: formatDate(date, dateFormat),
    original_date: date, // Store Date object for variations
    dt_fmt: dateFormat, // Store format string for CSV
    supplier: supplier,
    facility: facility,
    scope: template.scope,
    category: template.category,
  };

  // Add some extra fields that might appear in real data
  if (Math.random() > 0.5) {
    baseRecord.rate = randomFloat(50, 200);
    baseRecord.total = baseRecord.quantity * baseRecord.rate;
  }
  if (Math.random() > 0.7) {
    baseRecord.invoice_number = `INV-${date.getFullYear()}-${String(index).padStart(4, '0')}`;
  }

  return baseRecord;
}

function applyUnitVariation(record: Record<string, any>, template: any): Record<string, any> {
  const variations = UNIT_VARIATIONS[template.units[0]] || template.units;
  const newUnit = randomChoice(variations.filter(u => u !== record.unit));
  
  // Convert quantity to new unit
  let newQuantity = record.quantity;
  if (template.type === 'electricity') {
    if (record.unit === 'kWh' && newUnit === 'MWh') newQuantity = record.quantity / 1000;
    else if (record.unit === 'MWh' && newUnit === 'kWh') newQuantity = record.quantity * 1000;
    else if (record.unit === 'kWh' && newUnit === 'Wh') newQuantity = record.quantity * 1000;
    else if (record.unit === 'Wh' && newUnit === 'kWh') newQuantity = record.quantity / 1000;
    else if (newUnit === 'units') newQuantity = record.quantity;
  } else if (template.type === 'diesel' || template.type === 'petrol') {
    if (record.unit === 'L' && newUnit === 'kL') newQuantity = record.quantity / 1000;
    else if (record.unit === 'kL' && newUnit === 'L') newQuantity = record.quantity * 1000;
    else if (record.unit === 'L' && newUnit === 'mL') newQuantity = record.quantity * 1000;
    else if (record.unit === 'mL' && newUnit === 'L') newQuantity = record.quantity / 1000;
    else if (record.unit === 'L' && newUnit === 'drum') newQuantity = record.quantity / 200;
    else if (record.unit === 'drum' && newUnit === 'L') newQuantity = record.quantity * 200;
  } else if (template.type === 'lpg') {
    if (record.unit === 'kg' && newUnit === 'cylinder') newQuantity = record.quantity / 19;
    else if (record.unit === 'cylinder' && newUnit === 'kg') newQuantity = record.quantity * 19;
  } else if (template.type === 'natural_gas') {
    // SCM, Nm3, m3 are roughly equivalent
    newQuantity = record.quantity;
  } else if (template.type === 'freight') {
    if (record.unit === 'shipment' && newUnit === 'shipments') newQuantity = record.quantity;
    else if (record.unit === 'shipments' && newUnit === 'shipment') newQuantity = record.quantity;
  } else if (template.type === 'business_travel') {
    // pkm is the only unit, no conversion needed
    newQuantity = record.quantity;
  } else if (template.type === 'waste') {
    if (record.unit === 'L' && newUnit === 'm3') newQuantity = record.quantity / 1000;
    else if (record.unit === 'm3' && newUnit === 'L') newQuantity = record.quantity * 1000;
    else if (record.unit === 'kg' && newUnit === 'tonne') newQuantity = record.quantity / 1000;
    else if (record.unit === 'tonne' && newUnit === 'kg') newQuantity = record.quantity * 1000;
  } else if (template.type === 'purchased_steam') {
    if (record.unit === 'tonnes' && newUnit === 'kg') newQuantity = record.quantity * 1000;
    else if (record.unit === 'kg' && newUnit === 'tonnes') newQuantity = record.quantity / 1000;
    else if (record.unit === 'tonnes' && newUnit === 'MWh') newQuantity = record.quantity * 6.3; // rough conversion
    else if (record.unit === 'MWh' && newUnit === 'tonnes') newQuantity = record.quantity / 6.3;
  } else if (template.type.startsWith('refrigerant_')) {
    // Refrigerants only use 'kg' as unit, no conversion needed
    newQuantity = record.quantity;
  }

  return {
    ...record,
    quantity: Math.round(newQuantity * 100) / 100,
    unit: newUnit,
  };
}

function applyDateVariation(record: Record<string, any>): Record<string, any> {
  const newFormat = randomChoice(DATE_FORMATS.filter(f => f !== record.dt_fmt));
  const date = record.original_date instanceof Date ? record.original_date : new Date(record.original_date);
  return {
    ...record,
    date: formatDate(date, newFormat),
    dt_fmt: newFormat,
  };
}

function applyDuplicate(record: Record<string, any>, group: string): Record<string, any> {
  // Create a duplicate with minor variations
  return {
    ...record,
    duplicate_group: group,
    is_duplicate: true,
  };
}

function applyReviewRequired(record: Record<string, any>, template: any): Record<string, any> {
  const reviewTypes = ['missing_unit', 'ambiguous_activity', 'insufficient_evidence', 'uncertain_facility', 'unsupported_combination'];
  const reviewType = randomChoice(reviewTypes);
  
  switch (reviewType) {
    case 'missing_unit':
      delete record.unit;
      break;
    case 'ambiguous_activity':
      record.activity = 'unknown_fuel';
      break;
    case 'insufficient_evidence':
      record.quantity = null;
      break;
    case 'uncertain_facility':
      record.facility = 'Unknown Location';
      break;
    case 'unsupported_combination':
      record.activity = 'exotic_material';
      record.unit = 'barrels';
      break;
  }
  return {
    ...record,
    review_type: reviewType,
    is_review_required: true,
  };
}

function applyMalformed(record: Record<string, any>): Record<string, any> {
  const malformedTypes = ['invalid_quantity', 'impossible_unit', 'invalid_date', 'missing_required_fields', 'malformed_row'];
  const malformedType = randomChoice(malformedTypes);
  
  switch (malformedType) {
    case 'invalid_quantity':
      record.quantity = 'not_a_number';
      break;
    case 'impossible_unit':
      record.unit = 'bananas';
      break;
    case 'invalid_date':
      record.date = 'not_a_date';
      break;
    case 'missing_required_fields':
      delete record.activity;
      delete record.quantity;
      break;
    case 'malformed_row':
      record.extra_field_with_weird_chars = '<script>alert(1)</script>';
      break;
  }
  return {
    ...record,
    malformed_type: malformedType,
    is_malformed: true,
  };
}

function applyAdversarial(record: Record<string, any>): Record<string, any> {
  const adversarialTypes = ['csv_formula_injection', 'xss_payload', 'sql_injection', 'command_injection', 'path_traversal', 'oversized_field'];
  const adversarialType = randomChoice(adversarialTypes);
  
  switch (adversarialType) {
    case 'csv_formula_injection':
      record.quantity = '=1+1';
      record.formula_injection = '=HYPERLINK("http://evil.com", "Click")';
      break;
    case 'xss_payload':
      record.supplier = '<script>alert("xss")</script>';
      break;
    case 'sql_injection':
      record.facility = "'; DROP TABLE users; --";
      break;
    case 'command_injection':
      record.activity = 'test; cat /etc/passwd';
      break;
    case 'path_traversal':
      record.invoice_number = '../../../etc/passwd';
      break;
    case 'oversized_field':
      record.notes = 'x'.repeat(10000);
      break;
  }
  return {
    ...record,
    adversarial_type: adversarialType,
    is_adversarial: true,
  };
}

export function generateStressDataset(config: BenchmarkConfig): StressRecord[] {
  const records: StressRecord[] = [];
  const allTemplates = [...ACTIVITY_TEMPLATES.scope1, ...ACTIVITY_TEMPLATES.scope2, ...ACTIVITY_TEMPLATES.scope3];
  
  let rowNumber = 1;
  let duplicateGroupCounter = 0;
  
  const totalClean = Math.floor(config.targetRows * config.cleanRatio);
  const totalUnitVariation = Math.floor(config.targetRows * config.unitVariationRatio);
  const totalDateVariation = Math.floor(config.targetRows * config.dateVariationRatio);
  const totalDuplicate = Math.floor(config.targetRows * config.duplicateRatio);
  const totalReviewRequired = Math.floor(config.targetRows * config.reviewRequiredRatio);
  const totalMalformed = Math.floor(config.targetRows * config.malformedRatio);
  const totalAdversarial = Math.floor(config.targetRows * config.adversarialRatio);
  
  const typeCounts = {
    CLEAN: totalClean,
    UNIT_VARIATION: totalUnitVariation,
    DATE_VARIATION: totalDateVariation,
    DUPLICATE: totalDuplicate,
    REVIEW_REQUIRED: totalReviewRequired,
    MALFORMED: totalMalformed,
    ADVERSARIAL: totalAdversarial,
  };
  
  // Adjust to match exact target
  const totalGenerated = Object.values(typeCounts).reduce((a, b) => a + b, 0);
  if (totalGenerated < config.targetRows) {
    typeCounts.CLEAN += config.targetRows - totalGenerated;
  }
  
  for (const [type, count] of Object.entries(typeCounts)) {
    for (let i = 0; i < count; i++) {
      const template = randomChoice(allTemplates);
      const baseRecord = generateBaseRecord(template, rowNumber);
      baseRecord.original_date = new Date(baseRecord.date);
      baseRecord.date_format = DATE_FORMATS.find(f => formatDate(new Date(baseRecord.date), f) === baseRecord.date) || 'YYYY-MM-DD';
      
      let record: StressRecord;
      
      switch (type) {
        case 'CLEAN':
          record = {
            rowNumber,
            sheetName: 'Sheet1',
            rawData: baseRecord,
            expectedStatus: 'CLEAN',
            expectedActivityType: template.canonical,
            expectedQuantity: baseRecord.quantity,
            expectedUnit: baseRecord.unit,
          };
          break;
          
        case 'UNIT_VARIATION':
          const variedRecord = applyUnitVariation({ ...baseRecord }, template);
          record = {
            rowNumber,
            sheetName: 'Sheet1',
            rawData: variedRecord,
            expectedStatus: 'UNIT_VARIATION',
            expectedActivityType: template.canonical,
            expectedQuantity: variedRecord.quantity,
            expectedUnit: variedRecord.unit,
          };
          break;
          
        case 'DATE_VARIATION':
          const dateVariedRecord = applyDateVariation({ ...baseRecord });
          record = {
            rowNumber,
            sheetName: 'Sheet1',
            rawData: dateVariedRecord,
            expectedStatus: 'DATE_VARIATION',
            expectedActivityType: template.canonical,
            expectedQuantity: baseRecord.quantity,
            expectedUnit: baseRecord.unit,
          };
          break;
          
        case 'DUPLICATE':
          const duplicateGroup = `dup_group_${Math.floor(duplicateGroupCounter / 3)}`;
          duplicateGroupCounter++;
          const duplicateRecord = applyDuplicate({ ...baseRecord }, duplicateGroup);
          record = {
            rowNumber,
            sheetName: 'Sheet1',
            rawData: duplicateRecord,
            expectedStatus: 'DUPLICATE',
            expectedActivityType: template.canonical,
            expectedQuantity: baseRecord.quantity,
            expectedUnit: baseRecord.unit,
            duplicateGroup,
          };
          break;
          
        case 'REVIEW_REQUIRED':
          const reviewRecord = applyReviewRequired({ ...baseRecord }, template);
          record = {
            rowNumber,
            sheetName: 'Sheet1',
            rawData: reviewRecord,
            expectedStatus: 'REVIEW_REQUIRED',
            expectedActivityType: template.canonical,
            expectedQuantity: baseRecord.quantity,
            expectedUnit: baseRecord.unit,
          };
          break;
          
        case 'MALFORMED':
          const malformedRecord = applyMalformed({ ...baseRecord });
          record = {
            rowNumber,
            sheetName: 'Sheet1',
            rawData: malformedRecord,
            expectedStatus: 'MALFORMED',
            expectedActivityType: template.canonical,
            expectedQuantity: baseRecord.quantity,
            expectedUnit: baseRecord.unit,
          };
          break;
          
        case 'ADVERSARIAL':
          const adversarialRecord = applyAdversarial({ ...baseRecord });
          record = {
            rowNumber,
            sheetName: 'Sheet1',
            rawData: adversarialRecord,
            expectedStatus: 'ADVERSARIAL',
            expectedActivityType: template.canonical,
            expectedQuantity: baseRecord.quantity,
            expectedUnit: baseRecord.unit,
          };
          break;
      }
      
      records.push(record);
      rowNumber++;
    }
  }
  
  // Shuffle records
  for (let i = records.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [records[i], records[j]] = [records[j], records[i]];
  }
  
  // Renumber rows after shuffle
  records.forEach((r, i) => {
    r.rowNumber = i + 1;
  });
  
  return records;
}

export function generateCsvContent(records: StressRecord[]): string {
  const headers = [
    'activity', 'quantity', 'unit', 'date', 'supplier', 'facility', 
    'scope', 'category', 'rate', 'total', 'invoice_number',
    'duplicate_group', 'is_duplicate', 'review_type', 'is_review_required',
    'malformed_type', 'is_malformed', 'adversarial_type', 'is_adversarial',
    'date_fmt'
  ];
  
  const rows = records.map(r => {
    const values = headers.map(h => {
      const val = r.rawData[h];
      if (val === undefined || val === null) return '';
      if (typeof val === 'string' && (val.includes(',') || val.includes('"') || val.includes('\n'))) {
        return `"${val.replace(/"/g, '""')}"`;
      }
      return String(val);
    });
    return values.join(',');
  });
  
  return [headers.join(','), ...rows].join('\n');
}

export function generateXlsxBuffer(records: StressRecord[]): Buffer {
  // This would require a library like xlsx
  // For now, return CSV as buffer
  return Buffer.from(generateCsvContent(records), 'utf8');
}

export function createBenchmarkConfig(targetRows: number): BenchmarkConfig {
  return {
    organizationId: BENCHMARK_ORG_ID,
    userId: BENCHMARK_USER_ID,
    targetRows,
    cleanRatio: 0.90,  // More clean data for performance testing
    unitVariationRatio: 0.05,
    dateVariationRatio: 0.02,
    duplicateRatio: 0.02,
    reviewRequiredRatio: 0.01,
    malformedRatio: 0.0,
    adversarialRatio: 0.0,
  };
}

export { BENCHMARK_ORG_ID, BENCHMARK_USER_ID, ACTIVITY_TEMPLATES, StressRecord, BenchmarkConfig };