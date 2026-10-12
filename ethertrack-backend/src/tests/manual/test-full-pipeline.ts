import 'dotenv/config';
import { aiModelGateway } from '../../services/ai/modelGateway.mts';
import { classifyDocumentML } from '../../services/ingestion/ai/mlDocumentClassifier';
import { TwoPassExtractor, createTwoPassExtractor } from '../../services/ingestion/ai/twoPassExtractor';
import { ActivityNormalizationEngine } from '../../services/activityNormalizationService';
import { FactorResolutionService } from '../../services/factorResolutionService';
import { FactorResolutionInput } from '../../services/factorResolutionService';
import { CalculationEngine } from '../../services/calculationEngine/CalculationEngine';
import { Decimal } from 'decimal.js';

process.env.AI_MOCK_PROVIDER = 'true';

interface TestActivity {
  name: string;
  canonicalType: string;
  rawActivity: string;
  category: string;
  scope: 1 | 2 | 3;
  quantity: number;
  unit: string;
  activityDate: string;
  facility: string;
  supplier: string;
  documentText: string;
  expectedFactorCode: string;
}

const TEST_ACTIVITIES: TestActivity[] = [
  {
    name: 'Electricity',
    canonicalType: 'GRID_ELECTRICITY',
    rawActivity: 'electricity',
    category: 'Purchased Electricity',
    scope: 2,
    quantity: 12500,
    unit: 'kWh',
    activityDate: '2024-08-15',
    facility: 'Pune Plant',
    supplier: 'MSEDCL',
    documentText: 'Invoice No: MSEDCL-2024-001\nSupplier: MSEDCL\nDate: 15/08/2024\nBilling Period: 01/08/2024 - 31/08/2024\nConsumption: 12,500 kWh\nFacility: Pune Plant',
    expectedFactorCode: 'IN-GRID-AVG-2024',
  },
  {
    name: 'Diesel',
    canonicalType: 'DIESEL_COMBUSTION',
    rawActivity: 'diesel',
    category: 'Stationary Combustion',
    scope: 1,
    quantity: 2400,
    unit: 'L',
    activityDate: '2024-08-15',
    facility: 'Ambattur, Chennai',
    supplier: 'IOCL',
    documentText: 'Invoice No: IOCL-2024-001\nSupplier: IOCL\nDate: 15/08/2024\nProduct: High Speed Diesel\nQuantity: 2,400 L\nRate: ₹92.50/L\nTotal: ₹222,000\nDelivery: Factory Gate, Ambattur, Chennai',
    expectedFactorCode: 'IN-DIESEL-HSD-STATIONARY-2024',
  },
  {
    name: 'Freight',
    canonicalType: 'UPSTREAM_TRANSPORT',
    rawActivity: 'freight',
    category: 'Upstream Transportation',
    scope: 3,
    quantity: 150,
    unit: 'tkm',
    activityDate: '2024-08-15',
    facility: 'Pune Plant',
    supplier: 'Blue Dart Express Ltd',
    documentText: 'Consignment Note: BD-2024-08-001\nCarrier: Blue Dart Express Ltd\nDate: 15-Aug-2024\nFrom: Mumbai Warehouse\nTo: Pune Plant\nShipments: 1\nWeight: 500 kg\nDistance: 150 km\nService: Express Surface',
    expectedFactorCode: 'IN-ROAD-FREIGHT-HGV-2024',
  },
  {
    name: 'Business Travel',
    canonicalType: 'BUSINESS_TRAVEL_AIR',
    rawActivity: 'air travel',
    category: 'Business Travel',
    scope: 3,
    quantity: 1150,
    unit: 'pkm',
    activityDate: '2024-08-15',
    facility: 'Mumbai to Delhi',
    supplier: 'Air India',
    documentText: 'Ticket No: AI-2024-08-001\nAirline: Air India\nDate: 15-Aug-2024\nFrom: Mumbai (BOM)\nTo: Delhi (DEL)\nDistance: 1,150 km\nClass: Economy\nPassenger: John Doe',
    expectedFactorCode: 'IN-AIR-DOM-ECONOMY-2024',
  },
  {
    name: 'Waste',
    canonicalType: 'WASTE_DISPOSAL',
    rawActivity: 'waste',
    category: 'Waste Treatment',
    scope: 3,
    quantity: 0.5,
    unit: 'tonne',
    activityDate: '2024-08-10',
    facility: 'Pune',
    supplier: 'Hazardous Waste Management Ltd',
    documentText: 'Manifest No: HWM-2024-001\nTransporter: Hazardous Waste Management Ltd\nDate: 10-Aug-2024\nWaste Type: Hazardous Liquid\nQuantity: 500 L\nFrom: Plot 42, MIDC Pune\nTo: TSDF Facility, Mumbai\nCategory: Schedule I Waste',
    expectedFactorCode: 'IN-HAZ-WASTE-LANDFILL-2024',
  },
  {
    name: 'LPG',
    canonicalType: 'LPG_COMBUSTION',
    rawActivity: 'lpg',
    category: 'Stationary Combustion',
    scope: 1,
    quantity: 1900,
    unit: 'kg',
    activityDate: '2024-08-15',
    facility: 'Chennai Kitchen',
    supplier: 'IOCL',
    documentText: 'Invoice No: IOCL-2024-020\nSupplier: IOCL\nDate: 15/08/2024\nProduct: LPG Commercial\nQuantity: 1,900 kg\nRate: ₹85.00/kg\nTotal: ₹161,500\nDelivery: Chennai Kitchen',
    expectedFactorCode: 'IN-LPG-COMMERCIAL-2024',
  },
];

async function testActivity(normalizationEngine: ActivityNormalizationEngine, factorService: FactorResolutionService, calcEngine: CalculationEngine, twoPassExtractor: any, testContext: any, act: TestActivity) {
  console.log(`\n=== Testing ${act.name} (${act.canonicalType}) ===`);
  
  // 1. Manual Entry Normalization
  console.log('\n--- Manual Entry Normalization ---');
  const normResult = await normalizationEngine.normalize({
    date: act.activityDate,
    activity: act.rawActivity,
    quantity: act.quantity,
    unit: act.unit,
    scope: act.scope,
    category: act.category,
    methodologyId: 'GHG_PROTOCOL_CORPORATE',
    methodologyVersion: '2015',
    qualityTier: 'ESTIMATED',
    evidenceIds: [],
    facilityId: act.facility,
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
  
  if (!normResult.success || !normResult.activity) {
    console.log('  ✗ Normalization FAILED:', normResult.errors);
    return false;
  }
  
  console.log(`  ✓ Normalization: ${normResult.activity.activityType} | ${normResult.activity.normalizedQuantity} ${normResult.activity.normalizedUnit}`);
  
  // 2. Factor Resolution
  console.log('\n--- Factor Resolution ---');
  const factorResult = await FactorResolutionService.resolveFactor({
    activityType: normResult.activity.activityType,
    unit: normResult.activity.normalizedUnit,
    geography: normResult.activity.geography || 'INDIA',
    calculationDate: normResult.activity.activityDate,
    scope: normResult.activity.scope,
    categoryCode: normResult.activity.ghgpCategoryCode,
    qualityTier: normResult.activity.qualityTier,
    methodologyId: normResult.activity.methodologyId,
    methodologyVersion: normResult.activity.methodologyVersion,
    organizationId: '00000000-0000-0000-0000-000000000001',
  });
  
  if (!factorResult.success || !factorResult.factor) {
    console.log('  ✗ Factor resolution FAILED:', factorResult.error);
    return false;
  }
  
  const factor = factorResult.factor;
  console.log(`  ✓ Factor: ${factor.factorCode} (${factor.factorVersionId})`);
  console.log(`    Value: ${factor.factorValue} ${factor.unitNumerator}/${factor.unitDenominator}`);
  console.log(`    Source: ${factor.source} | Methodology: ${factor.methodology}`);
  
  // 3. Calculation
  console.log('\n--- Calculation ---');
  const calcRequest = {
    calculationId: '',
    idempotencyKey: '',
    organizationId: '00000000-0000-0000-0000-000000000001',
    businessUnitId: '',
    facilityId: '',
    assetId: '',
    emissionSourceId: '',
    activityDate: act.activityDate,
    geography: 'INDIA',
    sector: 'ALL',
    methodologyId: 'GHG_PROTOCOL_CORPORATE',
    methodologyVersion: '2015',
    qualityTier: 'ESTIMATED',
    calculationMethod: 'ACTIVITY_FACTOR',
    formulaId: 'ACTIVITY_FACTOR_V1',
    formulaVersion: '1.0.0',
    metadata: {},
    requestedBy: 'test',
    requestedAt: new Date().toISOString(),
    activityType: normResult.activity.activityType,
    ghgpScope: normResult.activity.scope,
    ghgpCategory: normResult.activity.ghgpCategory,
    quantity: new Decimal(normResult.activity.normalizedQuantity.toString()),
    unit: normResult.activity.normalizedUnit,
    factorCode: factor.factorCode,
    factorVersionId: factor.factorVersionId,
  };
  
  const calcResult = await calcEngine.calculate(calcRequest);
  
  if (!calcResult) {
    console.log('  ✗ Calculation FAILED');
    return false;
  }
  
  console.log(`  ✓ Calculation: CO₂e = ${calcResult.calculatedValue} tCO₂e`);
  console.log(`    Calculation Hash: ${calcResult.calculationHash}`);
  
  // 4. AI Extraction (CSV/AI pathway)
  console.log('\n--- AI Extraction (CSV/AI) ---');
  const classification = await classifyDocumentML(act.documentText, 'text/plain', { hasText: true });
  console.log(`  Document Type: ${classification.documentType}`);
  
  const aiExtractor = createTwoPassExtractor({
    enablePass1Discovery: true,
    enablePass2Extraction: true,
    enableValidation: true,
    enableRetry: true,
    maxRetries: 1,
    retryOnIncomplete: true,
  });
  
  const aiResult = await aiExtractor.extract(act.documentText, classification, {
    organizationId: '00000000-0000-0000-0000-000000000001',
    userId: '00000000-0000-0000-0000-000000000002',
    requestedBy: '00000000-0000-0000-0000-000000000002',
  });
  
  if (aiResult.finalActivities.length === 0) {
    console.log('  ✗ AI extraction returned no activities');
    return false;
  }
  
  const aiAct = aiResult.finalActivities[0];
  console.log(`  ✓ AI Extraction: ${aiAct.classification.activityType} | ${aiAct.reconstructedActivity.fields.quantity?.value} ${aiAct.reconstructedActivity.fields.unit?.value}`);
  
  // 5. Equivalence Check
  console.log('\n--- EQUIVALENCE CHECK ---');
  const manualAct = normResult.activity!;
  
  const activityMatch = manualAct.activityType === aiAct.classification.activityType;
  const qtyMatch = manualAct.normalizedQuantity.toString() === String(aiAct.reconstructedActivity.fields.quantity?.value);
  const unitMatch = manualAct.normalizedUnit.toLowerCase() === String(aiAct.reconstructedActivity.fields.unit?.value).toLowerCase();
  
  console.log(`  Activity Type: ${activityMatch ? '✓' : '✗'} (Manual: ${manualAct.activityType}, AI: ${aiAct.classification.activityType})`);
  console.log(`  Quantity: ${qtyMatch ? '✓' : '✗'} (Manual: ${manualAct.normalizedQuantity}, AI: ${aiAct.reconstructedActivity.fields.quantity?.value})`);
  console.log(`  Unit: ${unitMatch ? '✓' : '✗'} (Manual: ${manualAct.normalizedUnit}, AI: ${aiAct.reconstructedActivity.fields.unit?.value})`);
  
  const factorMatch = factor.factorCode === act.expectedFactorCode;
  console.log(`  Factor Code: ${factorMatch ? '✓' : '✗'} (Expected: ${act.expectedFactorCode}, Got: ${factor.factorCode})`);
  
  return activityMatch && qtyMatch && unitMatch && factorMatch;
}

async function main() {
  console.log('═══════════════════════════════════════════════════════════════');
  console.log('  FULL PIPELINE TEST - All 6 Activities');
  console.log('  ActivityNormalizationEngine → FactorResolutionService → CalculationEngine');
  console.log('═══════════════════════════════════════════════════════════════\n');
  
  await aiModelGateway.initialize();
  
  const normalizationEngine = new ActivityNormalizationEngine();
  await normalizationEngine.initialize();
  
  const factorService = new FactorResolutionService();
  
  const calcEngine = new CalculationEngine();
  await calcEngine.initialize();
  
  const testContext = {
    organizationId: '00000000-0000-0000-0000-000000000001',
    userId: '00000000-0000-0000-0000-000000000002',
    requestedBy: '00000000-0000-0000-0000-000000000002',
  };
  
  let passed = 0;
  let failed = 0;
  
  for (const act of TEST_ACTIVITIES) {
    const result = await testActivity(normalizationEngine, factorService, calcEngine, null, testContext, act);
    if (result) {
      passed++;
    } else {
      failed++;
    }
  }
  
  console.log('\n═══════════════════════════════════════════════════════════════');
  console.log('  SUMMARY');
  console.log('═══════════════════════════════════════════════════════════════\n');
  console.log(`  Total: ${TEST_ACTIVITIES.length}`);
  console.log(`  Passed: ${passed}`);
  console.log(`  Failed: ${failed}`);
  
  if (failed === 0) {
    console.log('\n✓ ALL ACTIVITIES PASSED FULL PIPELINE TEST!');
  } else {
    console.log('\n✗ SOME ACTIVITIES FAILED');
    process.exit(1);
  }
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});