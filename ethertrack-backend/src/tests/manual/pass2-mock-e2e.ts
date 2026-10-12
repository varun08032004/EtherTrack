import 'dotenv/config';
import { aiModelGateway } from '../../services/ai/modelGateway.mts';
import { TwoPassExtractor, createTwoPassExtractor } from '../../services/ingestion/ai/twoPassExtractor';
import { classifyDocumentML } from '../../services/ingestion/ai/mlDocumentClassifier';
import { ActivityNormalizationEngine } from '../../services/activityNormalizationService';
import { FactorResolutionService } from '../../services/factorResolutionService';
import { CalculationEngine } from '../../services/calculationEngine/CalculationEngine';

process.env.AI_MOCK_PROVIDER = 'true';

async function runMockE2ETest(name: string, documentText: string, expectedActivityType: string, expectedScope: 1 | 2 | 3, expectedCategory: string) {
  console.log(`\n=== E2E Test: ${name} ===`);
  
  await aiModelGateway.initialize();
  
  const classification = await classifyDocumentML(documentText, 'text/plain', { hasText: true });
  console.log('Document type:', classification.documentType);
  
  const context = {
    organizationId: '00000000-0000-0000-0000-000000000001',
    userId: '00000000-0000-0000-0000-000000000002',
  };
  
  const twoPassExtractor = createTwoPassExtractor({
    enablePass1Discovery: true,
    enablePass2Extraction: true,
    enableValidation: true,
    enableRetry: true,
    maxRetries: 1,
    retryOnIncomplete: true,
  });
  
  const result = await twoPassExtractor.extract(documentText, classification, context);
  console.log('Pass 1 candidates:', result.pass1.activities.length);
  console.log('Pass 2 extractions:', result.pass2.length);
  console.log('Final activities:', result.finalActivities.length);
  console.log('Validation recommendation:', result.validation.recommendation);
  console.log('Evidence valid:', result.evidenceValidation.isValid);
  
  let passed = true;
  
  for (const act of result.finalActivities) {
    console.log(`\n  Activity: ${act.classification.activityType}`);
    console.log(`  Quantity: ${act.reconstructedActivity.fields.quantity?.value} ${act.reconstructedActivity.fields.unit?.value}`);
    console.log(`  Date: ${act.reconstructedActivity.fields.activityDate?.value}`);
    console.log(`  Supplier: ${act.reconstructedActivity.fields.supplier?.value}`);
    console.log(`  Facility: ${act.reconstructedActivity.fields.facility?.value}`);
    console.log(`  Geography: ${act.reconstructedActivity.fields.geography?.value}`);
    console.log(`  Region: ${act.reconstructedActivity.fields.region?.value}`);
    console.log(`  City: ${act.reconstructedActivity.fields.city?.value}`);
    console.log(`  Scope: ${act.classification.scope}`);
    console.log(`  Category: ${act.classification.category}`);
    console.log(`  Confidence: ${act.confidence.overall}`);
    
    if (act.classification.activityType !== expectedActivityType) {
      console.log(`  ❌ FAIL: Expected activityType ${expectedActivityType}, got ${act.classification.activityType}`);
      passed = false;
    } else {
      console.log(`  ✓ PASS: activityType matches`);
    }
    
    if (act.classification.scope !== expectedScope) {
      console.log(`  ❌ FAIL: Expected scope ${expectedScope}, got ${act.classification.scope}`);
      passed = false;
    } else {
      console.log(`  ✓ PASS: scope matches`);
    }
    
    if (act.classification.category !== expectedCategory) {
      console.log(`  ❌ FAIL: Expected category ${expectedCategory}, got ${act.classification.category}`);
      passed = false;
    } else {
      console.log(`  ✓ PASS: category matches`);
    }
  }
  
  if (result.finalActivities.length === 0) {
    console.log('  ❌ FAIL: No activities extracted');
    passed = false;
  }
  
  // Test normalization engine
  console.log('\n  --- Normalization Engine ---');
  const normalizationEngine = new ActivityNormalizationEngine();
  await normalizationEngine.initialize();
  
  for (const act of result.finalActivities) {
    try {
      const normalized = await normalizationEngine.normalizeActivity(act, context);
      console.log(`  Normalized: ${normalized.activityType}, qty: ${normalized.quantity}, unit: ${normalized.unit}`);
      console.log(`  ✓ Normalization successful`);
    } catch (e) {
      console.log(`  ❌ Normalization failed: ${e.message}`);
      passed = false;
    }
  }
  
  // Test factor resolution
  console.log('\n  --- Factor Resolution ---');
  const factorService = new FactorResolutionService();
  
  for (const act of result.finalActivities) {
    try {
      const factorResult = await factorService.resolveFactor({
        activityType: act.classification.activityType,
        unit: act.reconstructedActivity.fields.unit?.value || '',
        geography: act.reconstructedActivity.fields.geography?.value || 'INDIA',
        activityDate: act.reconstructedActivity.fields.activityDate?.value || new Date().toISOString().split('T')[0],
      });
      console.log(`  Factor: ${factorResult.factorValue} ${factorResult.factorUnit}`);
      console.log(`  Factor Version: ${factorResult.factorVersionId}`);
      console.log(`  ✓ Factor resolution successful`);
    } catch (e) {
      console.log(`  ❌ Factor resolution failed: ${e.message}`);
      passed = false;
    }
  }
  
  // Test calculation engine
  console.log('\n  --- Calculation Engine ---');
  const calculationEngine = new CalculationEngine();
  await calculationEngine.initialize();
  
  for (const act of result.finalActivities) {
    try {
      const calcResult = await calculationEngine.calculate({
        activityType: act.classification.activityType,
        quantity: act.reconstructedActivity.fields.quantity?.value || 0,
        unit: act.reconstructedActivity.fields.unit?.value || '',
        activityDate: act.reconstructedActivity.fields.activityDate?.value || new Date().toISOString().split('T')[0],
        geography: act.reconstructedActivity.fields.geography?.value || 'INDIA',
        scope: act.classification.scope,
      });
      console.log(`  CO2e: ${calcResult.co2e} ${calcResult.co2eUnit}`);
      console.log(`  Factor: ${calcResult.factorUsed} ${calcResult.factorUnit}`);
      console.log(`  Calculation Hash: ${calcResult.calculationHash}`);
      console.log(`  ✓ Calculation successful`);
    } catch (e) {
      console.log(`  ❌ Calculation failed: ${e.message}`);
      passed = false;
    }
  }
  
  return passed;
}

async function main() {
  console.log('Starting Pass 2 Mock E2E Pipeline Tests...');
  console.log('============================================');
  
  let allPassed = true;
  
  // Test electricity
  allPassed = await runMockE2ETest(
    'Electricity Bill',
    'Invoice No: MSEDCL-2024-001\nSupplier: MSEDCL\nDate: 15/08/2024\nBilling Period: 01/08/2024 - 31/08/2024\nConsumption: 12,500 kWh\nFacility: Pune Plant\nAddress: Mumbai, Maharashtra\nState: Maharashtra',
    'GRID_ELECTRICITY',
    2,
    'Purchased Electricity'
  ) && allPassed;
  
  // Test diesel
  allPassed = await runMockE2ETest(
    'Diesel Invoice',
    'Invoice No: IOCL-2024-001\nSupplier: IOCL\nDate: 15/08/2024\nProduct: Diesel HSD\nQuantity: 2,400 L\nRate: Rs 88.50/L\nDelivery: Factory Gate, Ambattur, Chennai',
    'DIESEL_COMBUSTION',
    1,
    'Stationary Combustion'
  ) && allPassed;
  
  // Test freight
  allPassed = await runMockE2ETest(
    'Freight Invoice',
    'Invoice No: BD-2024-001\nSupplier: Blue Dart Express Ltd\nDate: 15-Aug-2024\nService: Freight Transport\nShipments: 1\nDistance: 150 km\nWeight: 2.5 tonnes\nFrom: Mumbai To: Pune\nSHIP TO: Pune Plant',
    'UPSTREAM_TRANSPORT',
    3,
    'TRANSPORT'
  ) && allPassed;
  
  // Test travel
  allPassed = await runMockE2ETest(
    'Travel Document',
    'Ticket No: AI-801-2024\nSupplier: Air India\nDate: 15-Aug-2024\nFlight: AI 801\nFrom: Mumbai (BOM) To: Delhi (DEL)\nDistance: 1,150 km',
    'BUSINESS_TRAVEL_AIR',
    3,
    'Business Travel'
  ) && allPassed;
  
  // Test waste
  allPassed = await runMockE2ETest(
    'Waste Manifest',
    'Manifest No: WM-2024-001\nSupplier: Hazardous Waste Management Ltd\nDate: 10-Aug-2024\nWaste: Used Oil (Hazardous)\nQuantity: 500 L\nTreatment: Recycling\nSite: Plot 42, MIDC Pune',
    'WASTE_DISPOSAL',
    3,
    'Waste Treatment'
  ) && allPassed;
  
  console.log('\n============================================');
  if (allPassed) {
    console.log('✓ ALL MOCK E2E TESTS PASSED');
  } else {
    console.log('❌ SOME TESTS FAILED');
  }
}

main().catch(console.error);