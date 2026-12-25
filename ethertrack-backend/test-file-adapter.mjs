import { FileImportAdapter } from './src/services/ingestion/file/fileImportAdapter.js';
import { parseCSV } from './src/services/ingestion/file/csvParser.js';
import { mapColumns } from './src/services/ingestion/file/columnMapper.js';
import { parseCSVSheet } from './src/services/ingestion/file/csvParser.js';
import { ActivityNormalizationEngine } from './src/services/activityNormalizationService.js';

const TEST_CSV = "date,activity,quantity,unit,notes,scope\n" +
  "2024-01-15,diesel,500,L,Generator Set A,1\n" +
  "2024-01-31,electricity,45000,kWh,Jan electricity bill,2\n" +
  "2024-01-10,air travel,1148,km,Flight BOM-DEL,3\n" +
  "2024-02-15,diesel,500,L,Generator Set A - DUPLICATE,1\n" +
  "2024-02-28,Invalid Activity Name,100,kg,Missing factor mapping,2\n" +
  "2024-03-31,electricity,42000,kWh,Feb electricity bill,2\n" +
  "2024-03-10,air travel,5000,km,Flight DEL-LHR,3\n" +
  "2024-04-15,lpg,200,kg,Canteen operations,1\n" +
  "# Test run: " + Date.now();

async function testFileAdapter() {
  console.log('=== Testing FileImportAdapter step by step ===\n');
  
  const csvBuffer = Buffer.from(TEST_CSV);
  
  // Parse CSV
  const sheets = await import('./src/services/ingestion/file/csvParser.js').then(m => m.parseCSV(csvBuffer));
  const sheet = sheets[0];
  
  // Map columns
  const { mapColumns } = await import('./src/services/ingestion/file/columnMapper.js');
  const mappings = mapColumns(sheet.headers, sheet.sampleRows, {
    activityTypes: Array.from(new Set(sheet.sampleRows.map(r => r.activity || r.activityType || '').filter(Boolean)))
  });
  
  // Parse rows
  const { parseCSVSheet } = await import('./src/services/ingestion/file/csvParser.js');
  const parsedRows = parseCSVSheet(sheet, mappings, { scope: undefined });
  
  // Get first row
  const firstRow = parsedRows[0];
  console.log('First row:');
  console.log('  rowNumber:', firstRow.rowNumber);
  console.log('  sheetName:', firstRow.sheetName);
  console.log('  status:', firstRow.status);
  console.log('  mappedData:', JSON.stringify(firstRow.mappedData, null, 2));
  console.log('  activityCandidates:', JSON.stringify(firstRow.activityCandidates));
  
  // Create rawInput exactly as FileImportAdapter does
  const rawInput = {
    date: firstRow.mappedData.activityDate || new Date().toISOString().split('T')[0],
    activity: firstRow.mappedData.activityType,
    quantity: firstRow.mappedData.quantity,
    unit: firstRow.mappedData.unit,
    scope: firstRow.mappedData.scope,
    category: firstRow.mappedData.category,
    methodologyId: firstRow.mappedData.methodologyId || 'GHG_PROTOCOL_CORPORATE',
    methodologyVersion: firstRow.mappedData.methodologyVersion || '2015',
    qualityTier: firstRow.mappedData.qualityTier || 'ESTIMATED',
    evidenceIds: [],
    facilityId: firstRow.mappedData.facilityId,
    assetId: firstRow.mappedData.assetId,
    emissionSourceId: firstRow.mappedData.emissionSourceId,
    buId: firstRow.mappedData.buId,
    periodId: undefined,
    methodologyVersionId: firstRow.mappedData.methodologyVersionId,
    factorVersionId: firstRow.mappedData.factorVersionId,
    factorCode: firstRow.mappedData.factorCode,
    geography: firstRow.mappedData.geography,
    sector: firstRow.mappedData.sector,
    calculationMethod: firstRow.mappedData.calculationMethod || 'ACTIVITY_FACTOR',
    formulaId: firstRow.mappedData.formulaId || 'ACTIVITY_FACTOR_V1',
    formulaVersion: firstRow.mappedData.formulaVersion || '1.0.0',
    metadata: {
      ...firstRow.mappedData.metadata,
      fileImport: {
        jobId: 'test',
        fileName: 'test.csv',
        rowNumber: firstRow.rowNumber,
        sheetName: firstRow.sheetName,
        sourceReportedCO2e: firstRow.mappedData.co2e
      }
    },
    requestedBy: 'file-import',
    requestedAt: new Date().toISOString()
  };
  
  console.log('\nRaw input to normalization engine (from FileImportAdapter pattern):');
  console.log('  activity:', rawInput.activity, 'typeof:', typeof rawInput.activity);
  console.log('  quantity:', rawInput.quantity, 'typeof:', typeof rawInput.quantity);
  console.log('  unit:', rawInput.unit, 'typeof:', typeof rawInput.unit);
  console.log('  date:', rawInput.date, 'typeof:', typeof rawInput.date);
  console.log('  scope:', rawInput.scope, 'typeof:', typeof rawInput.scope);
  console.log('  category:', rawInput.category, 'typeof:', typeof rawInput.category);
  console.log('  methodologyId:', rawInput.methodologyId);
  console.log('  methodologyVersion:', rawInput.methodologyVersion);
  console.log('  qualityTier:', rawInput.qualityTier);
  
  // Test normalization with this exact input
  const { ActivityNormalizationEngine } = await import('./src/services/activityNormalizationService.js');
  const engine = new ActivityNormalizationEngine();
  await engine.initialize();
  
  const result = await engine.normalize(rawInput);
  console.log('\nNormalization result:');
  console.log('  success:', result.success);
  if (result.success) {
    console.log('  activityType:', result.activity?.activityType);
    console.log('  normalizedQuantity:', result.activity?.normalizedQuantity?.toString());
    console.log('  normalizedUnit:', result.activity?.normalizedUnit);
    console.log('  scope:', result.activity?.scope);
  } else {
    console.log('  errors:', result.errors);
  }
}

testFileAdapter().catch(console.error);