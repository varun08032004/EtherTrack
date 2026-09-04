import { ParsedQuantityUnit, ParsedDate } from './types';

const INDIAN_NUMBER_REGEX = /^[\d\s,]+(\.\d+)?$/;
const SCIENTIFIC_NOTATION_REGEX = /^\d+(\.\d+)?[eE][+-]?\d+$/;
const CURRENCY_PREFIX_REGEX = /^[₹$€£¥]\s*/;
const QUANTITY_UNIT_COMBINED_REGEX = /^([\d\s,]+(\.\d+)?)\s*([a-zA-Zµ%°\/]+.*?)\s*$/;
const NUMBER_WITH_COMMAS_REGEX = /^[\d,]+(\.\d+)?$/;

const UNIT_PATTERNS: Array<{ pattern: RegExp; unit: string }> = [
  { pattern: /^(k?wh|kWh|KWH|Kwh)$/i, unit: 'kWh' },
  { pattern: /^(mwh|MWH|MWh)$/i, unit: 'MWh' },
  { pattern: /^(gwh|GWH|GWh)$/i, unit: 'GWh' },
  { pattern: /^(joule|j|J)$/i, unit: 'J' },
  { pattern: /^(kj|KJ|Kj)$/i, unit: 'kJ' },
  { pattern: /^(mj|MJ|Mj)$/i, unit: 'MJ' },
  { pattern: /^(gj|GJ|Gj)$/i, unit: 'GJ' },
  { pattern: /^(btu|BTU|Btu)$/i, unit: 'BTU' },
  { pattern: /^(mmbtu|MMBTU|Mmbtu)$/i, unit: 'MMBTU' },
  { pattern: /^(l|litre|liter|L)$/i, unit: 'L' },
  { pattern: /^(kl|KL|Kl)$/i, unit: 'kL' },
  { pattern: /^(ml|ML|Ml)$/i, unit: 'mL' },
  { pattern: /^(m3|m³|M3|M³|cubic meter|cubic metre)$/i, unit: 'm³' },
  { pattern: /^(kg|KG|Kg)$/i, unit: 'kg' },
  { pattern: /^(t|tonne|metric ton|MT|Mt)$/i, unit: 't' },
  { pattern: /^(lb|lbs|pound|pounds)$/i, unit: 'lb' },
  { pattern: /^(km|KM|Km)$/i, unit: 'km' },
  { pattern: /^(m|meter|metre|M)$/i, unit: 'm' },
  { pattern: /^(hr|hour|hours|H)$/i, unit: 'hr' },
  { pattern: /^(yr|year|years|Y)$/i, unit: 'yr' },
  { pattern: /^(mw|MW|Mw)$/i, unit: 'MW' },
  { pattern: /^(kw|KW|Kw)$/i, unit: 'kW' },
  { pattern: /^(w|W)$/i, unit: 'W' },
  { pattern: /^(v|V|volt|volts)$/i, unit: 'V' },
  { pattern: /^(a|A|amp|amps|ampere|amperes)$/i, unit: 'A' },
  { pattern: /^(kva|KVA|Kva)$/i, unit: 'kVA' },
  { pattern: /^(kvar|KVAR|Kvar)$/i, unit: 'kVAR' },
  { pattern: /^(tco2e|tCO2e|tCO₂e|tonnes co2e|tonnes CO2e)$/i, unit: 'tCO2e' },
  { pattern: /^(kgco2e|kgCO2e|kgCO₂e|kg co2e|kg CO2e)$/i, unit: 'kgCO2e' },
  { pattern: /^(co2e|CO2e|CO₂e)$/i, unit: 'tCO2e' },
  { pattern: /^(scm|SCM|Scm|standard cubic meter)$/i, unit: 'SCM' },
  { pattern: /^(n m3|nm3|NM3|normal cubic meter)$/i, unit: 'Nm³' },
];

export function parseQuantityUnit(value: unknown): ParsedQuantityUnit {
  if (value === null || value === undefined || value === '') {
    return { quantity: null, unit: null, originalValue: '', confidence: 0 };
  }

  const str = String(value).trim();
  const originalValue = str;

  if (!str) {
    return { quantity: null, unit: null, originalValue: '', confidence: 0 };
  }

  // Try combined pattern first (e.g., "500 litres", "2.5 MWh")
  const combinedMatch = str.match(QUANTITY_UNIT_COMBINED_REGEX);
  if (combinedMatch) {
    const qtyStr = combinedMatch[1].replace(/,/g, '').replace(/\s+/g, '');
    const unitStr = combinedMatch[3].trim();
    const quantity = parseFloat(qtyStr);
    
    if (!isNaN(quantity)) {
      const normalizedUnit = normalizeUnit(unitStr);
      return {
        quantity,
        unit: normalizedUnit || unitStr,
        originalValue,
        confidence: normalizedUnit ? 0.95 : 0.7
      };
    }
  }

  // Try to parse as plain number (may have commas, spaces)
  const cleanStr = str.replace(/,/g, '').replace(/\s+/g, '');
  if (NUMBER_WITH_COMMAS_REGEX.test(cleanStr) || SCIENTIFIC_NOTATION_REGEX.test(cleanStr)) {
    const quantity = parseFloat(cleanStr);
    if (!isNaN(quantity)) {
      return { quantity, unit: null, originalValue, confidence: 0.8 };
    }
  }

  // Try Indian number format (1,00,000 or 1 00 000)
  const indianClean = str.replace(/[,\s]/g, '');
  if (/^\d+(\.\d+)?$/.test(indianClean)) {
    const quantity = parseFloat(indianClean);
    if (!isNaN(quantity)) {
      return { quantity, unit: null, originalValue, confidence: 0.75 };
    }
  }

  return { quantity: null, unit: null, originalValue, confidence: 0 };
}

export function normalizeUnit(unit: string): string | null {
  if (!unit) return null;
  const trimmed = unit.trim();
  
  for (const { pattern, unit: normalized } of UNIT_PATTERNS) {
    if (pattern.test(trimmed)) {
      return normalized;
    }
  }
  
  return null;
}

export function parseNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  
  const str = String(value).trim();
  if (!str) return null;
  
  // Remove currency symbols
  const noCurrency = str.replace(CURRENCY_PREFIX_REGEX, '');
  
  // Remove commas and spaces
  const clean = noCurrency.replace(/,/g, '').replace(/\s+/g, '');
  
  const num = parseFloat(clean);
  return isNaN(num) ? null : num;
}

export function parseDate(value: unknown): ParsedDate {
  if (value === null || value === undefined || value === '') {
    return { date: null, originalValue: '', format: '', ambiguous: false, confidence: 0 };
  }

  const str = String(value).trim();
  const originalValue = str;

  if (!str) {
    return { date: null, originalValue: '', format: '', ambiguous: false, confidence: 0 };
  }

  // Excel serial date (number)
  const num = parseFloat(str);
  if (!isNaN(num) && num > 25569 && num < 100000) { // Excel dates start from 1900
    const date = excelSerialToDate(num);
    return { date, originalValue, format: 'excel-serial', ambiguous: false, confidence: 0.9 };
  }

  // ISO format YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      return { date: str, originalValue, format: 'YYYY-MM-DD', ambiguous: false, confidence: 1.0 };
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const ddmmyyyy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (ddmmyyyy) {
    const day = parseInt(ddmmyyyy[1], 10);
    const month = parseInt(ddmmyyyy[2], 10);
    const year = parseInt(ddmmyyyy[3], 10);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      const date = `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
      const ambiguous = day <= 12 && month <= 12; // Could be MM/DD or DD/MM
      return { date, originalValue, format: 'DD/MM/YYYY', ambiguous, confidence: ambiguous ? 0.6 : 0.9 };
    }
  }

  // MM/DD/YYYY or MM-DD-YYYY
  const mmddyyyy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (mmddyyyy) {
    const month = parseInt(mmddyyyy[1], 10);
    const day = parseInt(mmddyyyy[2], 10);
    const year = parseInt(mmddyyyy[3], 10);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      const date = `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
      const ambiguous = day <= 12 && month <= 12;
      return { date, originalValue, format: 'MM/DD/YYYY', ambiguous, confidence: ambiguous ? 0.6 : 0.9 };
    }
  }

  // Month name formats: "15 Jan 2026", "Jan 15 2026", "January 2026"
  const monthNames = [
    'jan', 'feb', 'mar', 'apr', 'may', 'jun',
    'jul', 'aug', 'sep', 'oct', 'nov', 'dec'
  ];
  const monthMap: Record<string, number> = {};
  monthNames.forEach((m, i) => { monthMap[m] = i + 1; });

  // "DD MMM YYYY" or "DD-MMM-YYYY"
  const ddMonYYYY = str.match(/^(\d{1,2})[\s\-\.]([a-zA-Z]{3,9})[\s\-\.](\d{4})$/);
  if (ddMonYYYY) {
    const day = parseInt(ddMonYYYY[1], 10);
    const monthStr = ddMonYYYY[2].toLowerCase().substring(0, 3);
    const year = parseInt(ddMonYYYY[3], 10);
    const month = monthMap[monthStr];
    if (month && day >= 1 && day <= 31) {
      const date = `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
      return { date, originalValue, format: 'DD MMM YYYY', ambiguous: false, confidence: 0.95 };
    }
  }

  // "MMM DD, YYYY" or "MMM DD YYYY"
  const monDDYYYY = str.match(/^([a-zA-Z]{3,9})[\s\-\.](\d{1,2})[\s\,\-]*(\d{4})$/);
  if (monDDYYYY) {
    const monthStr = monDDYYYY[1].toLowerCase().substring(0, 3);
    const day = parseInt(monDDYYYY[2], 10);
    const year = parseInt(monDDYYYY[3], 10);
    const month = monthMap[monthStr];
    if (month && day >= 1 && day <= 31) {
      const date = `${year}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
      return { date, originalValue, format: 'MMM DD YYYY', ambiguous: false, confidence: 0.95 };
    }
  }

  // "Month YYYY" (no day)
  const monthYYYY = str.match(/^([a-zA-Z]{3,9})[\s\-](\d{4})$/);
  if (monthYYYY) {
    const monthStr = monthYYYY[1].toLowerCase().substring(0, 3);
    const year = parseInt(monthYYYY[2], 10);
    const month = monthMap[monthStr];
    if (month) {
      const date = `${year}-${month.toString().padStart(2, '0')}-01`;
      return { date, originalValue, format: 'MMM YYYY', ambiguous: false, confidence: 0.8 };
    }
  }

  // YYYY only
  if (/^\d{4}$/.test(str)) {
    const year = parseInt(str, 10);
    if (year >= 1900 && year <= 2100) {
      return { date: `${year}-01-01`, originalValue, format: 'YYYY', ambiguous: false, confidence: 0.7 };
    }
  }

  return { date: null, originalValue, format: 'unknown', ambiguous: false, confidence: 0 };
}

function excelSerialToDate(serial: number): string {
  // Excel epoch: 1900-01-01 (but Excel incorrectly treats 1900 as leap year)
  // JavaScript epoch: 1970-01-01
  const excelEpoch = new Date(1900, 0, 1);
  const jsEpoch = new Date(1970, 0, 1);
  const daysDiff = (excelEpoch.getTime() - jsEpoch.getTime()) / (1000 * 60 * 60 * 24);
  
  // Adjust for Excel's 1900 leap year bug
  const adjustedSerial = serial > 60 ? serial - 1 : serial;
  
  const ms = (adjustedSerial - daysDiff - 1) * 24 * 60 * 60 * 1000;
  const date = new Date(ms);
  return date.toISOString().split('T')[0];
}

export function parseScope(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = parseNumber(value);
  if (num !== null && (num === 1 || num === 2 || num === 3)) {
    return num;
  }
  const str = String(value).trim().toLowerCase();
  if (str === 'scope 1' || str === '1') return 1;
  if (str === 'scope 2' || str === '2') return 2;
  if (str === 'scope 3' || str === '3') return 3;
  return null;
}

export function parseQualityTier(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  const str = String(value).trim().toUpperCase();
  const tiers = ['MEASURED', 'ESTIMATED', 'DERIVED', 'ASSUMED'];
  const match = tiers.find(t => t === str || t.startsWith(str));
  return match || null;
}