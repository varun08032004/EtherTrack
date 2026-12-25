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

async function testStepByStep() {
  console.log('=== Step-by-step pipeline test ===\n');
  
  const csvBuffer = Buffer.from(TEST_CSV);
  
  // Step 1: Parse CSV
  console.log('Step 1: Parse CSV');
  const sheets = parseCSV(csvBuffer);
  console.log('Sheets:', sheets.length);
  const sheet = sheets[0];
  
  // Step 2: Map columns
  console.log('\nStep 2: Map columns');
  const mappings = mapColumns(sheet.headers, sheet.sampleRows, {
    activityTypes: Array.from(new Set(sheet.sampleRows.map(r => r.activity || r.activityType || '').filter(Boolean)))
  });
  mappings.forEach(m => console.log('  ' + m.sourceColumn + ' -> ' + m.targetField + ' (confidence: ' + m.confidence + ')'));
  
  // Step 3: Parse rows
  console.log('\nStep 3: Parse rows');
  const parsedRows = parseCSVSheet(sheet, mappings, { scope: undefined });
  console.log('Parsed rows:', parsedRows.length);
  
  for (const row of parsedRows) {
    console.log('\nRow ' + row.rowNumber + ':');
    console.log('  status:', row.status);
    console.log('  mappedData keys:', Object.keys(row.mappedData));
    console.log('  activityType:', row.mappedData.activityType);
    console.log('  quantity:', row.mappedData.quantity);
    console.log('  unit:', row.mappedData.unit);
    console.log('  activityDate:', row.mappedData.activityDate);
    console.log('  scope:', row.mappedData.scope);
    console.log('  activityCandidates:', JSON.stringify(row.activityCandidates));
  }
  
  // Step 4: Test normalization engine directly with first row's data
  console.log('\n\nStep 4: Test normalization engine directly');
  const { ActivityNormalizationEngine } = await import('./src/services/activityNormalizationService.js');
  
  const firstRow = parsedRows[0]; // diesel row
  console.log('\nFirst row mappedData:', JSON.stringify(firstRow.mappedData, null, 2));
  
  const rawInput = {
    date: firstRow.mappedData.activityDate,
    activity: firstRow.mappedData.activityType,
    quantity: firstRow.mappedData.quantity,
    unit: firstRow.mappedData.unit,
    scope: firstRow.mappedData.scope,
    category: firstRow.mappedData.category,
    methodologyId: 'GHG_PROTOCOL_CORPORATE',
    methodologyVersion: '2015',
    qualityTier: 'ESTIMATED',
    evidenceIds: [],
    facilityId: firstRow.mappedData.facilityId,
    assetId: firstRow.mappedData.assetId,
    emissionSourceId: firstRow.mappedData.emissionSourceId,
    buId: firstRow.mappedData.buId,
    periodId: undefined,
    methodologyVersionId: undefined,
    factorVersionId: firstRow.mappedData.factorVersionId,
    factorCode: firstRow.mappedData.factorCode,
    geography: firstRow.mappedData.geography,
    sector: firstRow.mappedData.sector,
    calculationMethod: firstRow.mappedData.calculationMethod || 'ACTIVITY_FACTOR',
    formulaId: firstRow.mappedData.formulaId || 'ACTIVITY_FACTOR_V1',
    formulaVersion: firstRow.mappedData.formulaVersion || '1.0.0',
    metadata: {},
    requestedBy: 'test',
    requestedAt: new Date().toISOString()
  };
  
  console.log('\nRaw input to normalization engine:');
  console.log('  activity:', rawInput.activity);
  console.log('  quantity:', rawInput.quantity);
  console.log('  unit:', rawInput.unit);
  console.log('  date:', rawInput.date);
  console.log('  scope:', rawInput.scope);
  
  const { ActivityNormalizationEngine: NormEngine } = await import('./src/services/activityNormalizationService.js');
  const normEngine = new NormEngine();
  await normEngine.initialize();
  
  const result = await normEngine.normalize(rawInput);
  console.log('\nNormalization result:');
  console.log('  success:', result.success);
  if (result.success) {
    console.log('  activityType:', result.activity?.activityType);
    console.log('  normalizedQuantity:', result.activity?.normalizedQuantity?.toString());
    console.log('  normalizedUnit:', result.activity?.normalizedUnit);
  } else {
    console.log('  errors:', result.errors);
  }
}

testStepByStep().catch(console.error);