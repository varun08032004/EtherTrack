import 'dotenv/config';
import { aiModelGateway } from '../../services/ai/modelGateway.mts';
import { ManualEntryAdapter } from '../../services/ingestion/manualEntryAdapter';
import { getFileImportAdapter } from '../../services/ingestion/file/fileImportAdapter';
import { classifyDocumentML } from '../../services/ingestion/ai/mlDocumentClassifier';
import { TwoPassExtractor, createTwoPassExtractor } from '../../services/ingestion/ai/twoPassExtractor';
import { classifyDocumentML } from '../../services/ingestion/ai/mlDocumentClassifier';
import { ActivityNormalizationEngine } from '../../services/activityNormalizationService';
import { FactorResolutionService } from '../../services/factorResolutionService';
import { CalculationEngine } from '../../services/calculationEngine/CalculationEngine';

process.env.AI_MOCK_PROVIDER = 'true';

interface TestCase {
  name: string;
  manualInput: {
    activityType: string;
    quantity: number;
    unit: string;
    activityDate: string;
    scope: 1 | 2 | 3;
    ghgpCategory: string;
    supplier?: string;
    facility?: string;
  };
  documentText: string;
  expectedActivityType: string;
  expectedQuantity: number;
  expectedUnit: string;
}

const TEST_CASES: TestCase[] = [
  {
    name: 'Electricity',
    manualInput: {
      activityType: 'GRID_ELECTRICITY',
      quantity: 12500,
      unit: 'kWh',
      activityDate: '2024-08-15',
      scope: 2,
      ghgpCategory: 'Purchased Electricity',
      supplier: 'MSEDCL',
      facility: 'Pune Plant',
    },
    documentText: 'Invoice No: MSEDCL-2024-001\nSupplier: MSEDCL\nDate: 15/08/2024\nBilling Period: 01/08/2024 - 31/08/2024\nConsumption: 12,500 kWh\nFacility: Pune Plant',
    expectedActivityType: 'GRID_ELECTRICITY',
    expectedQuantity: 12500,
    expectedUnit: 'kWh',
  },
  {
    name: 'Diesel',
    manualInput: {
      activityType: 'DIESEL_COMBUSTION',
      quantity: 2400,
      unit: 'L',
      activityDate: '2024-08-15',
      scope: 1,
      ghgpCategory: 'Stationary Combustion',
      supplier: 'IOCL',
      facility: 'Ambattur, Chennai',
    },
    documentText: 'Invoice No: IOCL-2024-001\nSupplier: IOCL\nDate: 15/08/2024\nProduct: High Speed Diesel\nQuantity: 2,400 L\nRate: ₹92.50/L\nTotal: ₹222,000\nDelivery: Factory Gate, Ambattur, Chennai',
    expectedActivityType: 'DIESEL_COMBUSTION',
    expectedQuantity: 2400,
    expectedUnit: 'L',
  },
  {
    name: 'Freight',
    manualInput: {
      activityType: 'upstream transport',
      quantity: 1,
      unit: 'shipment',
      activityDate: '2024-08-15',
      scope: 3,
      ghgpCategory: 'Upstream Transportation',
      supplier: 'Blue Dart Express Ltd',
      facility: 'Pune Plant',
    },
    documentText: 'Consignment Note: BD-2024-08-001\nCarrier: Blue Dart Express Ltd\nDate: 15-Aug-2024\nFrom: Mumbai Warehouse\nTo: Pune Plant\nShipments: 1\nWeight: 500 kg\nDistance: 150 km\nService: Express Surface',
    expectedActivityType: 'UPSTREAM_TRANSPORT',
    expectedQuantity: 1,
    expectedUnit: 'shipment',
  },
  {
    name: 'Business Travel',
    manualInput: {
      activityType: 'air travel',
      quantity: 1150,
      unit: 'km',
      activityDate: '2024-08-15',
      scope: 3,
      ghgpCategory: 'Business Travel',
      supplier: 'Air India',
      facility: 'Mumbai to Delhi',
    },
    documentText: 'Ticket No: AI-2024-08-001\nAirline: Air India\nDate: 15-Aug-2024\nFrom: Mumbai (BOM)\nTo: Delhi (DEL)\nDistance: 1,150 km\nClass: Economy\nPassenger: John Doe',
    expectedActivityType: 'BUSINESS_TRAVEL_AIR',
    expectedQuantity: 1150,
    expectedUnit: 'km',
  },
  {
    name: 'Waste',
    manualInput: {
      activityType: 'WASTE_DISPOSAL',
      quantity: 500,
      unit: 'L',
      activityDate: '2024-08-10',
      scope: 3,
      ghgpCategory: 'Waste Treatment',
      supplier: 'Hazardous Waste Management Ltd',
      facility: 'Pune',
    },
    documentText: 'Manifest No: HWM-2024-001\nTransporter: Hazardous Waste Management Ltd\nDate: 10-Aug-2024\nWaste Type: Hazardous Liquid\nQuantity: 500 L\nFrom: Plot 42, MIDC Pune\nTo: TSDF Facility, Mumbai\nCategory: Schedule I Waste',
    expectedActivityType: 'WASTE_DISPOSAL',
    expectedQuantity: 500,
    expectedUnit: 'L',
  },
];

async function runTestCase(normalizationEngine: any, twoPassExtractor: any, testContext: any, testCase: TestCase) {
  console.log(`\n=== Testing ${testCase.name} ===`);
  
  // Manual Entry Normalization
  console.log('\n--- Testing Manual Entry (Normalization Only) ---');
  const manualNormResult = await normalizationEngine.normalize({
    date: testCase.manualInput.activityDate,
    activity: testCase.manualInput.activityType,
    quantity: testCase.manualInput.quantity,
    unit: testCase.manualInput.unit,
    scope: testCase.manualInput.scope,
    category: testCase.manualInput.ghgpCategory,
    methodologyId: 'GHG_PROTOCOL_CORPORATE',
    methodologyVersion: '2015',
    qualityTier: 'ESTIMATED',
    evidenceIds: [],
    facilityId: testCase.manualInput.facility || '',
    assetId: '',
    emissionSourceId: '',
    buId: '',
    periodId: '',
    methodologyVersionId: '',
    factorVersionId: '',
    factorCode: '',
    geography: 'INDIA',
    sector: 'ALL',
    calculationMethod: 'ACTIVITY_FACTOR',
    formulaId: 'ACTIVITY_FACTOR_V1',
    formulaVersion: '1.0.0',
    metadata: {},
    requestedBy: 'manual-entry',
    requestedAt: new Date().toISOString()
  });
  
  console.log('Manual Entry Normalization:', manualNormResult.success ? 'PASS' : 'FAIL');
  if (!manualNormResult.success) {
    console.log('  Errors:', manualNormResult.errors);
    return false;
  }
  if (manualNormResult.success && manualNormResult.activity) {
    console.log('  Activity Type:', manualNormResult.activity.activityType);
    console.log('  Normalized Quantity:', manualNormResult.activity.normalizedQuantity.toString());
    console.log('  Normalized Unit:', manualNormResult.activity.normalizedUnit);
    console.log('  Activity Date:', manualNormResult.activity.activityDate);
    console.log('  Scope:', manualNormResult.activity.scope);
    console.log('  GHGP Category:', manualNormResult.activity.ghgpCategory);
  }
  
  // CSV/AI Extraction
  console.log('\n--- Testing CSV (AI Extraction) ---');
  const classification = await classifyDocumentML(testCase.documentText, 'text/plain', { hasText: true });
  console.log('Doc type:', classification.documentType);
  
  const result = await twoPassExtractor.extract(testCase.documentText, classification, testContext);
  console.log('Pass 1:', result.pass1.activities.length, 'candidates');
  console.log('Pass 2:', result.pass2.length, 'extractions');
  console.log('Final:', result.finalActivities.length, 'activities');
  for (const act of result.finalActivities) {
    console.log('  -', act.classification.activityType, 'qty:', act.reconstructedActivity.fields.quantity?.value, act.reconstructedActivity.fields.unit?.value);
    console.log('    Date:', act.reconstructedActivity.fields.activityDate?.value);
    console.log('    Supplier:', act.reconstructedActivity.fields.supplier?.value);
    console.log('    Facility:', act.reconstructedActivity.fields.geography?.value);
  }
  console.log(`Expected: ${testCase.expectedActivityType} qty: ${testCase.expectedQuantity} ${testCase.expectedUnit}`);
  
  // Compare
  console.log('\n=== EQUIVALENCE CHECK ===');
  if (manualNormResult.success && manualNormResult.activity && result.finalActivities.length > 0) {
    const manualAct = manualNormResult.activity;
    const aiAct = result.finalActivities[0];
    
    const activityMatch = manualAct.activityType === aiAct.classification.activityType;
    const qtyMatch = manualAct.normalizedQuantity.toString() === String(aiAct.reconstructedActivity.fields.quantity?.value);
    const unitMatch = manualAct.normalizedUnit.toLowerCase() === String(aiAct.reconstructedActivity.fields.unit?.value).toLowerCase();
    
    console.log('Activity Type Match:', activityMatch ? '✓' : '✗', `(Manual: ${manualAct.activityType}, AI: ${aiAct.classification.activityType})`);
    console.log('Quantity Match:', qtyMatch ? '✓' : '✗', `(Manual: ${manualAct.normalizedQuantity}, AI: ${aiAct.reconstructedActivity.fields.quantity?.value})`);
    console.log('Unit Match:', unitMatch ? '✓' : '✗', `(Manual: ${manualAct.normalizedUnit}, AI: ${aiAct.reconstructedActivity.fields.unit?.value})`);
    
    if (activityMatch && qtyMatch && unitMatch) {
      console.log('\n✓ EQUIVALENCE PROVEN: Manual entry and CSV/AI extraction produce the same canonical carbon truth!');
      return true;
    } else {
      console.log('\n✗ EQUIVALENCE FAILED: Differences detected between ingestion pathways.');
      return false;
    }
  }
  
  return false;
}

async function main() {
  console.log('Starting cross-ingestion equivalence test suite...');
  
  await aiModelGateway.initialize();
  
  const normalizationEngine = new ActivityNormalizationEngine();
  await normalizationEngine.initialize();
  
  const twoPassExtractor = createTwoPassExtractor({
    enablePass1Discovery: true,
    enablePass2Extraction: true,
    enableValidation: true,
    enableRetry: true,
    maxRetries: 1,
    retryOnIncomplete: true,
  });
  
  const testContext = {
    organizationId: '00000000-0000-0000-0000-000000000001',
    userId: '00000000-0000-0000-0000-000000000002',
    requestedBy: '00000000-0000-0000-0000-000000000002',
  };
  
  let passed = 0;
  let failed = 0;
  
  for (const testCase of TEST_CASES) {
    const result = await runTestCase(normalizationEngine, twoPassExtractor, testContext, testCase);
    if (result) {
      passed++;
    } else {
      failed++;
    }
  }
  
  console.log('\n\n========================================');
  console.log('CROSS-INGESTION EQUIVALENCE TEST SUMMARY');
  console.log('========================================');
  console.log(`Total Tests: ${TEST_CASES.length}`);
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log(`Success Rate: ${((passed / TEST_CASES.length) * 100).toFixed(1)}%`);
  
  if (failed === 0) {
    console.log('\n✓ ALL TESTS PASSED: Cross-ingestion equivalence proven for all activity types!');
  } else {
    console.log('\n✗ SOME TESTS FAILED: Equivalence not proven for all activity types.');
  }
  
  process.exit(failed === 0 ? 0 : 1);
}

main().catch(console.error);