import { SheetDiscoveryResult } from './types';
import { parseExcel, ExcelSheetResult } from './excelParser';
import { parseCSV, CSVSheetResult } from './csvParser';

export interface SheetDiscoveryOptions {
  minActivityLikelihood?: number;
  maxSheetsToProcess?: number;
  includeHidden?: boolean;
}

export function discoverSheets(
  buffer: Buffer,
  mimeType: string,
  options: SheetDiscoveryOptions = {}
): SheetDiscoveryResult[] {
  const {
    minActivityLikelihood = 15,
    maxSheetsToProcess = 10,
    includeHidden = false
  } = options;

  let sheets: (ExcelSheetResult | CSVSheetResult)[] = [];

  if (mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
      mimeType === 'application/vnd.ms-excel') {
    sheets = parseExcel(buffer, { maxSheets: maxSheetsToProcess });
  } else if (mimeType === 'text/csv' || mimeType === 'application/csv') {
    sheets = parseCSV(buffer);
  } else {
    throw new Error(`Unsupported file type: ${mimeType}`);
  }

  const results: SheetDiscoveryResult[] = sheets
    .map((sheet, index) => {
      const activityLikelihood = calculateActivityLikelihood(sheet.headers, sheet.sampleRows);
      const isHidden = 'hidden' in sheet ? sheet.hidden : false;
      
      return {
        sheetName: sheet.sheetName,
        sheetIndex: index,
        rowCount: sheet.rowCount,
        columnCount: sheet.headers.length,
        headerRowIndex: 0,
        headers: sheet.headers,
        activityLikelihood,
        isSelected: activityLikelihood >= minActivityLikelihood && (!isHidden || includeHidden),
        sampleRows: sheet.sampleRows
      };
    })
    .sort((a, b) => b.activityLikelihood - a.activityLikelihood)
    .slice(0, maxSheetsToProcess);

  // Auto-select the best sheet if none meet threshold but there are sheets
  const selected = results.filter(r => r.isSelected);
  if (selected.length === 0 && results.length > 0) {
    results[0].isSelected = true;
  }

  return results;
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

function parseNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const str = String(value).trim().replace(/,/g, '').replace(/\s+/g, '').replace(/^[₹$€£¥]\s*/, '');
  const num = parseFloat(str);
  return isNaN(num) ? null : num;
}

export function selectSheets(
  discoveries: SheetDiscoveryResult[],
  selectedSheetNames: string[]
): SheetDiscoveryResult[] {
  return discoveries.map(d => ({
    ...d,
    isSelected: selectedSheetNames.includes(d.sheetName)
  }));
}

export function getSheetRanking(discoveries: SheetDiscoveryResult[]): string {
  return discoveries
    .map((d, i) => 
      `${i + 1}. ${d.sheetName} (Likelihood: ${d.activityLikelihood}%, Rows: ${d.rowCount}, Cols: ${d.columnCount}, Selected: ${d.isSelected ? 'YES' : 'NO'})`
    )
    .join('\n');
}