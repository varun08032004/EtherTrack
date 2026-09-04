import { SheetDiscoveryResult, ParsedRow } from './types';
import { mapColumns, applyMapping } from './columnMapper';
import { parseQuantityUnit, parseDate, parseScope, parseQualityTier, parseNumber } from './valueParser';
import { classifyActivity } from './activityClassifier';
import * as XLSX from 'xlsx';

export interface ExcelParseOptions {
  maxRows?: number;
  maxSheets?: number;
  password?: string;
}

export interface ExcelSheetResult {
  sheetName: string;
  headers: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
  sampleRows: Record<string, unknown>[];
  hidden: boolean;
}

export function parseExcel(
  buffer: Buffer,
  options: ExcelParseOptions = {}
): ExcelSheetResult[] {
  const {
    maxRows = 50000,
    maxSheets = 20,
    password
  } = options;

  const workbook = XLSX.read(buffer, { 
    type: 'buffer',
    cellDates: true,
    cellNF: false,
    cellText: false,
    password,
    sheetRows: maxRows + 1 // +1 for header
  });

  const sheetNames = workbook.SheetNames.slice(0, maxSheets);
  const results: ExcelSheetResult[] = [];

  for (const sheetName of sheetNames) {
    const worksheet = workbook.Sheets[sheetName];
    if (!worksheet) continue;

    // Check if sheet is hidden
    const hidden = workbook.Workbook?.Sheets?.find((s: any) => s.name === sheetName)?.Hidden === 1;

    // Convert to JSON with header row
    const jsonData = XLSX.utils.sheet_to_json(worksheet, { 
      header: 1,
      defval: null,
      raw: false,
      dateNF: 'YYYY-MM-DD'
    });

    if (jsonData.length === 0) {
      results.push({
        sheetName,
        headers: [],
        rows: [],
        rowCount: 0,
        sampleRows: [],
        hidden
      });
      continue;
    }

    // Find header row (first row with sufficient non-null values)
    let headerRowIndex = 0;
    let headers: string[] = [];
    
    for (let i = 0; i < Math.min(jsonData.length, 10); i++) {
      const row = jsonData[i] as unknown[];
      const nonNullCount = row.filter(v => v !== null && v !== undefined && v !== '').length;
      if (nonNullCount >= Math.max(2, row.length * 0.3)) {
        headerRowIndex = i;
        headers = row.map((v, idx) => v ? String(v).trim() : `Column_${idx + 1}`);
        break;
      }
    }

    if (headers.length === 0 && jsonData.length > 0) {
      // Fallback: use first row
      headers = (jsonData[0] as unknown[]).map((v, idx) => v ? String(v).trim() : `Column_${idx + 1}`);
      headerRowIndex = 0;
    }

    // Parse data rows
    const dataRows = jsonData.slice(headerRowIndex + 1);
    const rows: Record<string, unknown>[] = [];
    
    for (const dataRow of dataRows.slice(0, maxRows)) {
      const arr = dataRow as unknown[];
      const obj: Record<string, unknown> = {};
      for (let j = 0; j < headers.length; j++) {
        obj[headers[j]] = arr[j];
      }
      // Skip completely empty rows
      if (Object.values(obj).some(v => v !== null && v !== undefined && v !== '')) {
        rows.push(obj);
      }
    }

    results.push({
      sheetName,
      headers,
      rows,
      rowCount: rows.length,
      sampleRows: rows.slice(0, 5),
      hidden
    });
  }

  return results;
}

export function discoverExcelSheets(buffer: Buffer): SheetDiscoveryResult[] {
  const sheets = parseExcel(buffer);
  
  return sheets.map((sheet, index) => {
    const activityLikelihood = calculateActivityLikelihood(sheet.headers, sheet.sampleRows);
    
    return {
      sheetName: sheet.sheetName,
      sheetIndex: index,
      rowCount: sheet.rowCount,
      columnCount: sheet.headers.length,
      headerRowIndex: 0, // We detect header row during parsing
      headers: sheet.headers,
      activityLikelihood,
      isSelected: activityLikelihood > 30 && !sheet.hidden,
      sampleRows: sheet.sampleRows
    };
  });
}

function calculateActivityLikelihood(
  headers: string[],
  sampleRows: Record<string, unknown>[]
): number {
  let score = 0;
  const headerStr = headers.join(' ').toLowerCase();
  const sampleStr = JSON.stringify(sampleRows).toLowerCase();

  const patterns = [
    { pattern: /activity|source|fuel|energy|category/, weight: 20 },
    { pattern: /quantity|qty|amount|consumption|usage|value/, weight: 20 },
    { pattern: /unit|uom/, weight: 15 },
    { pattern: /date|period|month|year/, weight: 15 },
    { pattern: /scope|ghg/, weight: 10 },
    { pattern: /facility|site|plant|location/, weight: 5 },
    { pattern: /co2|emission|carbon/, weight: 10 },
    { pattern: /co2e|tco2e|kgco2e/, weight: 15 }
  ];

  for (const { pattern, weight } of patterns) {
    if (pattern.test(headerStr) || pattern.test(sampleStr)) {
      score += weight;
    }
  }

  for (const row of sampleRows.slice(0, 3)) {
    for (const [key, value] of Object.entries(row)) {
      if (value !== null && value !== undefined && value !== '') {
        const num = parseNumber(value);
        if (num !== null && (key.toLowerCase().includes('qty') || key.toLowerCase().includes('amount') || key.toLowerCase().includes('value'))) {
          score += 5;
        }
      }
    }
  }

  return Math.min(100, score);
}

export function parseExcelSheet(
  sheet: ExcelSheetResult,
  mappings: ReturnType<typeof mapColumns>,
  context?: { scope?: 1 | 2 | 3 }
): ParsedRow[] {
  const results: ParsedRow[] = [];

  for (let i = 0; i < sheet.rows.length; i++) {
    const row = sheet.rows[i];
    const rowNumber = i + 2; // Excel rows are 1-indexed, +1 for header
    
    const mappedData = applyMapping(row, mappings);
    const errors: ParsedRow['errors'] = [];
    const warnings: ParsedRow['warnings'] = [];
    
    // Parse quantity
    let quantity: number | null = null;
    let unit: string | null = null;
    
    if (mappedData.quantity !== undefined) {
      const parsed = parseQuantityUnit(mappedData.quantity);
      quantity = parsed.quantity;
      unit = parsed.unit || (mappedData.unit as string) || null;
      
      if (parsed.confidence < 0.5) {
        warnings.push({
          field: 'quantity',
          code: 'LOW_CONFIDENCE_QUANTITY',
          message: `Low confidence parsing quantity: "${mappedData.quantity}"`,
          rawValue: mappedData.quantity
        });
      }
      
      if (quantity === null && mappedData.quantity !== null) {
        errors.push({
          field: 'quantity',
          code: 'INVALID_QUANTITY',
          message: `Could not parse quantity: "${mappedData.quantity}"`,
          severity: 'ERROR',
          rawValue: mappedData.quantity
        });
      }
    }

    // Parse unit if separate
    if (!unit && mappedData.unit) {
      unit = String(mappedData.unit);
    }

    // Parse date
    let activityDate: string | null = null;
    if (mappedData.activityDate !== undefined) {
      const parsed = parseDate(mappedData.activityDate);
      activityDate = parsed.date;
      
      if (parsed.ambiguous) {
        warnings.push({
          field: 'activityDate',
          code: 'AMBIGUOUS_DATE',
          message: `Ambiguous date format: "${mappedData.activityDate}" (parsed as ${parsed.format})`,
          rawValue: mappedData.activityDate
        });
      }
      
      if (!activityDate) {
        errors.push({
          field: 'activityDate',
          code: 'INVALID_DATE',
          message: `Could not parse date: "${mappedData.activityDate}"`,
          severity: 'ERROR',
          rawValue: mappedData.activityDate
        });
      }
    }

    // Parse scope
    let scope: number | null = null;
    if (mappedData.scope !== undefined) {
      scope = parseScope(mappedData.scope);
      if (scope === null && mappedData.scope !== null) {
        errors.push({
          field: 'scope',
          code: 'INVALID_SCOPE',
          message: `Invalid scope: "${mappedData.scope}" (must be 1, 2, or 3)`,
          severity: 'ERROR',
          rawValue: mappedData.scope
        });
      }
    }

    // Parse quality tier
    let qualityTier: string | null = null;
    if (mappedData.qualityTier !== undefined) {
      qualityTier = parseQualityTier(mappedData.qualityTier);
    }

    // Classify activity
    let activityCandidates: ActivityCandidate[] = [];
    if (mappedData.activityType !== undefined) {
      activityCandidates = classifyActivity(
        String(mappedData.activityType),
        { scope: scope || undefined, unitGroup: unit || undefined }
      );
      
      if (activityCandidates.length === 0) {
        errors.push({
          field: 'activityType',
          code: 'UNKNOWN_ACTIVITY',
          message: `Unknown activity type: "${mappedData.activityType}"`,
          severity: 'ERROR',
          rawValue: mappedData.activityType
        });
      } else if (activityCandidates.length > 1 && 
          activityCandidates[0].confidence - activityCandidates[1].confidence < 0.15) {
        warnings.push({
          field: 'activityType',
          code: 'AMBIGUOUS_ACTIVITY',
          message: `Ambiguous activity: top matches are ${activityCandidates.slice(0, 3).map(c => `${c.activityType} (${(c.confidence * 100).toFixed(0)}%)`).join(', ')}`,
          rawValue: mappedData.activityType
        });
      }
    } else {
      errors.push({
        field: 'activityType',
        code: 'MISSING_ACTIVITY',
        message: 'Activity type is required',
        severity: 'ERROR',
        rawValue: null
      });
    }

    // Check for pre-calculated CO2e
    let co2e: number | null = null;
    if (mappedData.co2e !== undefined) {
      co2e = parseNumber(mappedData.co2e);
      if (co2e !== null) {
        warnings.push({
          field: 'co2e',
          code: 'PRECALCULATED_EMISSIONS',
          message: `Pre-calculated CO2e detected: ${co2e} - will be audited against canonical calculation`,
          rawValue: mappedData.co2e
        });
      }
    }

    const status = errors.length > 0 ? 'INVALID' : (warnings.length > 0 ? 'WARNING' : 'VALID');

    results.push({
      rowNumber,
      sheetName: sheet.sheetName,
      rawData: row,
      mappedData,
      activityCandidates,
      errors,
      warnings,
      status
    });
  }

  return results;
}