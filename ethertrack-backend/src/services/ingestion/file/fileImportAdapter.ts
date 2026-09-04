import { 
  FileIngestionJob, 
  FileIngestionResult, 
  ParsedRow, 
  SheetDiscoveryResult,
  ColumnMapping,
  TargetField 
} from './types';
import { discoverSheets, selectSheets, getSheetRanking } from './sheetDiscovery';
import { parseCSV, parseCSVSheet, CSVSheetResult } from './csvParser';
import { parseExcel, parseExcelSheet, ExcelSheetResult } from './excelParser';
import { mapColumns } from './columnMapper';
import { IngestionEngine } from '../ingestionEngine';
import { ActivityNormalizationEngine, RawActivityInput } from '../../activityNormalizationService';
import { CalculationEngine } from '../../calculationEngine';
import { Decimal } from 'decimal.js';
import { createHash } from 'crypto';

export interface FileImportOptions {
  organizationId: string;
  userId: string;
  idempotencyKey?: string;
  reportingPeriodId?: string;
  selectedSheets?: string[];
  minActivityLikelihood?: number;
  metadata?: Record<string, unknown>;
}

export interface FileImportContext {
  fileName: string;
  fileBuffer: Buffer;
  mimeType: string;
  options: FileImportOptions;
}

export class FileImportAdapter {
  private ingestionEngine: IngestionEngine;
  private normalizationEngine: ActivityNormalizationEngine;
  private calculationEngine: CalculationEngine;

  constructor() {
    this.ingestionEngine = new IngestionEngine();
    this.normalizationEngine = new ActivityNormalizationEngine();
    this.calculationEngine = new CalculationEngine();
  }

  async initialize(): Promise<void> {
    await this.normalizationEngine.initialize();
    await this.calculationEngine.initialize();
  }

  async discoverSheets(
    buffer: Buffer, 
    mimeType: string, 
    options?: { minActivityLikelihood?: number }
  ): Promise<SheetDiscoveryResult[]> {
    return discoverSheets(buffer, mimeType, options);
  }

  getSheetRanking(discoveries: SheetDiscoveryResult[]): string {
    return getSheetRanking(discoveries);
  }

  async processFile(context: FileImportContext): Promise<FileImportResult> {
    const { fileName, fileBuffer, mimeType, options } = context;
    const fileHash = this.computeFileHash(fileBuffer);
    const jobId = `file-import-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    // Step 1: Sheet Discovery
    const discoveries = discoverSheets(fileBuffer, mimeType, {
      minActivityLikelihood: options.minActivityLikelihood || 15,
      maxSheetsToProcess: 10
    });

    // Step 2: Sheet Selection
    let selectedDiscoveries = discoveries;
    if (options.selectedSheets && options.selectedSheets.length > 0) {
      selectedDiscoveries = selectSheets(discoveries, options.selectedSheets);
    }

    const selectedSheets = selectedDiscoveries.filter(d => d.isSelected);
    if (selectedSheets.length === 0) {
      throw new Error('No sheets selected for import');
    }

    // Step 3: Parse each selected sheet
    const allParsedRows: ParsedRow[] = [];
    const sheetResults: Map<string, { rows: ParsedRow[]; mappings: ColumnMapping[] }> = new Map();

    for (const discovery of selectedSheets) {
      let sheets: (ExcelSheetResult | CSVSheetResult)[];
      
      if (mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
          mimeType === 'application/vnd.ms-excel') {
        const allSheets = parseExcel(fileBuffer);
        const sheet = allSheets.find(s => s.sheetName === discovery.sheetName);
        if (!sheet) continue;
        sheets = [sheet];
      } else {
        sheets = parseCSV(fileBuffer);
      }

      for (const sheet of sheets) {
        // Map columns for this sheet
        const mappings = mapColumns(
          sheet.headers,
          sheet.sampleRows,
          { 
            activityTypes: Array.from(new Set(sheet.sampleRows.map(r => r.activity || r.activityType || '').filter(Boolean)))
          }
        );

        // Parse rows
        let parsedRows: ParsedRow[];
        if (mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
            mimeType === 'application/vnd.ms-excel') {
          parsedRows = parseExcelSheet(sheet, mappings, { 
            scope: options.metadata?.defaultScope as 1 | 2 | 3 
          });
        } else {
          parsedRows = parseCSVSheet(sheet, mappings, { 
            scope: options.metadata?.defaultScope as 1 | 2 | 3 
          });
        }

        allParsedRows.push(...parsedRows);
        sheetResults.set(discovery.sheetName, { rows: parsedRows, mappings });
      }
    }

    // Step 4: Process valid rows through canonical pipeline
    const validRows = allParsedRows.filter(r => r.status === 'VALID');
    const calculationResults = [];

    for (const row of validRows) {
      try {
        const calcResult = await this.processRowThroughPipeline(row, options);
        calculationResults.push({ row: row.rowNumber, sheet: row.sheetName, success: true, result: calcResult });
      } catch (error) {
        calculationResults.push({ 
          row: row.rowNumber, 
          sheet: row.sheetName, 
          success: false, 
          error: error instanceof Error ? error.message : 'Unknown error' 
        });
      }
    }

    // Step 5: Build result
    const job: FileIngestionJob = {
      jobId,
      organizationId: options.organizationId,
      fileName,
      fileHash,
      fileSize: fileBuffer.length,
      mimeType,
      sourceType: mimeType.includes('excel') ? 'EXCEL' : 'CSV',
      status: 'COMPLETED',
      totalRows: allParsedRows.length,
      successfulRows: calculationResults.filter(r => r.success).length,
      failedRows: allParsedRows.filter(r => r.status === 'INVALID').length + 
                  calculationResults.filter(r => !r.success).length,
      warningRows: allParsedRows.filter(r => r.status === 'WARNING').length,
      sheets: discoveries,
      createdAt: new Date().toISOString(),
      completedAt: new Date().toISOString(),
      createdBy: options.userId,
      metadata: options.metadata
    };

    return {
      jobId,
      totalRows: job.totalRows,
      successfulRows: job.successfulRows,
      failedRows: job.failedRows,
      warningRows: job.warningRows,
      results: allParsedRows,
      ingestionJob: job,
      calculationResults
    };
  }

  private async processRowThroughPipeline(
    row: ParsedRow,
    options: FileImportOptions
  ): Promise<any> {
    const activityCandidate = row.activityCandidates[0];
    if (!activityCandidate) {
      throw new Error('No activity candidate');
    }

    // Build raw input for normalization engine
    const rawInput: RawActivityInput = {
      date: row.mappedData.activityDate as string || new Date().toISOString().split('T')[0],
      activity: activityCandidate.activityType,
      quantity: row.mappedData.quantity as number,
      unit: row.mappedData.unit as string,
      scope: row.mappedData.scope as number,
      category: row.mappedData.category as string,
      methodologyId: row.mappedData.methodologyId as string || 'GHG_PROTOCOL_CORPORATE',
      methodologyVersion: row.mappedData.methodologyVersion as string || '2015',
      qualityTier: row.mappedData.qualityTier as string || 'ESTIMATED',
      evidenceIds: [],
      facilityId: row.mappedData.facility as string,
      assetId: row.mappedData.asset as string,
      emissionSourceId: row.mappedData.emissionSource as string,
      buId: row.mappedData.businessUnit as string,
      periodId: options.reportingPeriodId,
      factorVersionId: row.mappedData.factorVersionId as string,
      factorCode: row.mappedData.factorCode as string,
      geography: row.mappedData.geography as string,
      sector: row.mappedData.sector as string,
      calculationMethod: row.mappedData.calculationMethod as string || 'ACTIVITY_FACTOR',
      formulaId: row.mappedData.formulaId as string || 'ACTIVITY_FACTOR_V1',
      formulaVersion: row.mappedData.formulaVersion as string || '1.0.0',
      metadata: {
        ...row.mappedData.metadata,
        fileImport: {
          jobId: options.idempotencyKey,
          fileName: options.metadata?.fileName,
          rowNumber: row.rowNumber,
          sheetName: row.sheetName,
          sourceReportedCO2e: row.mappedData.co2e
        }
      },
      requestedBy: 'file-import',
      requestedAt: new Date().toISOString()
    };

    // Run through normalization engine
    const normalizationResult = await this.normalizationEngine.normalize(rawInput);
    
    if (!normalizationResult.success || !normalizationResult.activity) {
      throw new Error(`Normalization failed: ${normalizationResult.errors.map(e => e.message).join(', ')}`);
    }

    const normalizedActivity = normalizationResult.activity;

    // Calculate using CalculationEngine
    const calcRequest = {
      calculationId: '',
      idempotencyKey: options.idempotencyKey ? `${options.idempotencyKey}-row-${row.rowNumber}` : '',
      organizationId: options.organizationId,
      businessUnitId: row.mappedData.businessUnit as string,
      facilityId: row.mappedData.facility as string,
      assetId: row.mappedData.asset as string,
      emissionSourceId: row.mappedData.emissionSource as string,
      activityDate: rawInput.date,
      geography: rawInput.geography || 'INDIA',
      sector: rawInput.sector || 'ALL',
      methodologyId: rawInput.methodologyId,
      methodologyVersion: rawInput.methodologyVersion,
      qualityTier: rawInput.qualityTier,
      calculationMethod: rawInput.calculationMethod,
      formulaId: rawInput.formulaId,
      formulaVersion: rawInput.formulaVersion,
      metadata: rawInput.metadata,
      requestedBy: 'file-import',
      requestedAt: new Date().toISOString(),
      activityType: normalizedActivity.activityType,
      ghgpScope: normalizedActivity.scope,
      ghgpCategory: normalizedActivity.ghgpCategoryCode,
      quantity: new Decimal(normalizedActivity.normalizedQuantity),
      unit: normalizedActivity.normalizedUnit,
      factor: {
        factorId: normalizedActivity.factorResolution!.factorId,
        factorVersionId: normalizedActivity.factorResolution!.factorVersionId,
        factorCode: normalizedActivity.factorResolution!.factorCode,
        factorValue: new Decimal(normalizedActivity.factorResolution!.factorValue),
        unitNumerator: normalizedActivity.factorResolution!.factorUnitNumerator,
        unitDenominator: normalizedActivity.factorResolution!.factorUnitDenominator,
        source: normalizedActivity.factorResolution!.source,
        sourceVersion: normalizedActivity.factorResolution!.sourceVersion,
        publisher: normalizedActivity.factorResolution!.publisher,
        geography: normalizedActivity.factorResolution!.geography,
        region: normalizedActivity.factorResolution!.region,
        sector: normalizedActivity.factorResolution!.sector,
        scope: normalizedActivity.scope,
        category: normalizedActivity.activityType,
        methodology: normalizedActivity.factorResolution!.methodology,
        methodologyVersion: normalizedActivity.factorResolution!.methodologyVersion,
        effectiveFrom: normalizedActivity.factorResolution!.effectiveFrom,
        effectiveTo: normalizedActivity.factorResolution!.effectiveTo,
        provenance: {
          publisher: normalizedActivity.factorResolution!.provenance.publisher,
          sourceDocumentUrl: normalizedActivity.factorResolution!.provenance.sourceDocumentUrl,
          methodology: normalizedActivity.factorResolution!.provenance.methodology,
          gwpBasis: normalizedActivity.factorResolution!.provenance.gwpBasis,
          uncertaintyPct: normalizedActivity.factorResolution!.provenance.uncertaintyPct,
          qualityRating: normalizedActivity.factorResolution!.provenance.qualityRating
        },
        status: 'ACTIVE'
      },
      activityId: '',
      ghgpScope: normalizedActivity.scope,
      ghgpCategory: normalizedActivity.ghgpCategoryCode,
      quantity: new Decimal(normalizedActivity.normalizedQuantity),
      unit: normalizedActivity.normalizedUnit,
    };

    return await this.calculationEngine.calculate(calcRequest);
  }

  private computeFileHash(buffer: Buffer): string {
    return createHash('sha256').update(buffer).digest('hex').substring(0, 16);
  }

  getSheetRanking(discoveries: SheetDiscoveryResult[]): string {
    return getSheetRanking(discoveries);
  }
}

// Export singleton instance
let fileImportAdapter: FileImportAdapter | null = null;

export async function getFileImportAdapter(): Promise<FileImportAdapter> {
  if (!fileImportAdapter) {
    fileImportAdapter = new FileImportAdapter();
    await fileImportAdapter.initialize();
  }
  return fileImportAdapter;
}

export default FileImportAdapter;