import 'dotenv/config';
import { aiModelGateway } from '../../services/ai/modelGateway.mts';
import { classifyDocumentML } from '../../services/ingestion/ai/mlDocumentClassifier';
import { TwoPassExtractor, createTwoPassExtractor } from '../../services/ingestion/ai/twoPassExtractor';
import { ActivityNormalizationEngine } from '../../services/activityNormalizationService';

process.env.AI_MOCK_PROVIDER = 'true';

interface TestCase {
  name: string;
  rawActivity: string;
  expectedCanonical: string;
  manualInputs: Array<{
    quantity: number;
    unit: string;
    activityDate: string;
    scope: 1 | 2 | 3;
    ghgpCategory: string;
    supplier?: string;
    facility?: string;
    description: string;
  }>;
  documentTexts: Array<{
    text: string;
    expectedQuantity: number;
    expectedUnit: string;
    description: string;
  }>;
}

// Only test activity types that have mock scenarios
const FOCUSED_TEST_CASES: TestCase[] = [
  {
    name: 'Electricity Consumption',
    rawActivity: 'electricity',
    expectedCanonical: 'GRID_ELECTRICITY',
    manualInputs: [
      { quantity: 12500, unit: 'kWh', activityDate: '2024-01-15', scope: 2, ghgpCategory: 'Purchased Electricity', supplier: 'MSEDCL', facility: 'Pune Plant', description: 'Standard monthly bill (kWh)' },
      { quantity: 50000, unit: 'kWh', activityDate: '2024-02-15', scope: 2, ghgpCategory: 'Purchased Electricity', supplier: 'TATA Power', facility: 'Mumbai HQ', description: 'High consumption (kWh)' },
      { quantity: 1250, unit: 'MWh', activityDate: '2024-03-15', scope: 2, ghgpCategory: 'Purchased Electricity', supplier: 'BESCOM', facility: 'Bangalore DC', description: 'MWh unit (converts to 1,250,000 kWh)' },
      { quantity: 75000, unit: 'units', activityDate: '2024-04-15', scope: 2, ghgpCategory: 'Purchased Electricity', supplier: 'KSEB', facility: 'Kochi Plant', description: 'Units alias (kWh)' },
      { quantity: 2500, unit: 'GWh', activityDate: '2024-05-15', scope: 2, ghgpCategory: 'Purchased Electricity', supplier: 'CESCO', facility: 'Chennai Facility', description: 'GWh unit (converts to 2,500,000,000 kWh)' },
      { quantity: 500, unit: 'kVAh', activityDate: '2024-06-15', scope: 2, ghgpCategory: 'Purchased Electricity', supplier: 'Adani', facility: 'Ahmedabad Plant', description: 'kVAh unit test' },
      { quantity: 100000, unit: 'Wh', activityDate: '2024-07-15', scope: 2, ghgpCategory: 'Purchased Electricity', supplier: 'Torrent', facility: 'Surat Facility', description: 'Wh unit (converts to 100 kWh)' },
    ],
    documentTexts: [
      { text: 'Invoice No: MSEDCL-2024-001\nSupplier: MSEDCL\nDate: 15/01/2024\nBilling Period: 01/01/2024 - 31/01/2024\nConsumption: 12,500 kWh\nFacility: Pune Plant', expectedQuantity: 12500, expectedUnit: 'kWh', description: 'Standard kWh bill' },
      { text: 'Invoice No: TATA-2024-002\nSupplier: TATA Power\nDate: 15/02/2024\nBilling Period: 01/02/2024 - 29/02/2024\nConsumption: 50,000 kWh\nFacility: Mumbai HQ', expectedQuantity: 50000, expectedUnit: 'kWh', description: 'High volume kWh bill' },
      { text: 'Invoice No: BESCOM-2024-003\nSupplier: BESCOM\nDate: 15/03/2024\nBilling Period: 01/03/2024 - 31/03/2024\nConsumption: 1,250 MWh\nFacility: Bangalore DC', expectedQuantity: 1250000, expectedUnit: 'kWh', description: 'MWh converts to kWh' },
      { text: 'Invoice No: KSEB-2024-004\nSupplier: KSEB\nDate: 15/04/2024\nBilling Period: 01/04/2024 - 30/04/2024\nConsumption: 75,000 units\nFacility: Kochi Plant', expectedQuantity: 75000, expectedUnit: 'kWh', description: 'Units alias' },
      { text: 'Invoice No: CESCO-2024-005\nSupplier: CESCO\nDate: 15/05/2024\nBilling Period: 01/05/2024 - 31/05/2024\nConsumption: 2.5 GWh\nFacility: Chennai Facility', expectedQuantity: 2500000000, expectedUnit: 'kWh', description: 'GWh converts to kWh' },
      { text: 'Invoice No: ADANI-2024-006\nSupplier: Adani Electricity\nDate: 15/06/2024\nBilling Period: 01/06/2024 - 30/06/2024\nConsumption: 500 kVAh\nFacility: Ahmedabad Plant', expectedQuantity: 500, expectedUnit: 'kWh', description: 'kVAh test' },
      { text: 'Invoice No: TORRENT-2024-007\nSupplier: Torrent Power\nDate: 15/07/2024\nBilling Period: 01/07/2024 - 31/07/2024\nConsumption: 100,000 Wh\nFacility: Surat Facility', expectedQuantity: 100, expectedUnit: 'kWh', description: 'Wh converts to kWh' },
    ],
  },
  {
    name: 'Diesel Combustion',
    rawActivity: 'diesel',
    expectedCanonical: 'DIESEL_COMBUSTION',
    manualInputs: [
      { quantity: 2400, unit: 'L', activityDate: '2024-01-15', scope: 1, ghgpCategory: 'Stationary Combustion', supplier: 'IOCL', facility: 'Ambattur, Chennai', description: 'Standard diesel delivery (L)' },
      { quantity: 50000, unit: 'L', activityDate: '2024-02-15', scope: 1, ghgpCategory: 'Stationary Combustion', supplier: 'BPCL', facility: 'Mumbai Refinery', description: 'Bulk diesel (L)' },
      { quantity: 50, unit: 'kL', activityDate: '2024-03-15', scope: 1, ghgpCategory: 'Stationary Combustion', supplier: 'HPCL', facility: 'Delhi Depot', description: 'kL unit (converts to 50,000 L)' },
      { quantity: 1200000, unit: 'mL', activityDate: '2024-04-15', scope: 1, ghgpCategory: 'Stationary Combustion', supplier: 'Shell', facility: 'Pune Plant', description: 'mL unit (converts to 1,200 L)' },
      { quantity: 100, unit: 'drums', activityDate: '2024-05-15', scope: 1, ghgpCategory: 'Stationary Combustion', supplier: 'IOCL', facility: 'Kolkata Terminal', description: 'Drums test (not supported yet)' },
    ],
    documentTexts: [
      { text: 'Invoice No: IOCL-2024-001\nSupplier: IOCL\nDate: 15/01/2024\nProduct: High Speed Diesel\nQuantity: 2,400 L\nRate: 92.50/L\nTotal: 222,000\nDelivery: Factory Gate, Ambattur, Chennai', expectedQuantity: 2400, expectedUnit: 'L', description: 'Standard L invoice' },
      { text: 'Invoice No: BPCL-2024-002\nSupplier: BPCL\nDate: 15/02/2024\nProduct: HSD\nQuantity: 50,000 L\nRate: 91.00/L\nTotal: 4,550,000\nDelivery: Mumbai Refinery Gate', expectedQuantity: 50000, expectedUnit: 'L', description: 'Bulk L invoice' },
      { text: 'Invoice No: HPCL-2024-003\nSupplier: HPCL\nDate: 15/03/2024\nProduct: Diesel\nQuantity: 50 kL\nRate: 92,000/kL\nTotal: 4,600,000\nDelivery: Delhi Depot', expectedQuantity: 50000, expectedUnit: 'L', description: 'kL converts to L' },
      { text: 'Invoice No: SHELL-2024-004\nSupplier: Shell\nDate: 15/04/2024\nProduct: Diesel\nQuantity: 1,200,000 mL\nRate: 0.092/mL\nTotal: 110,400\nDelivery: Pune Plant', expectedQuantity: 1200, expectedUnit: 'L', description: 'mL converts to L' },
      { text: 'Invoice No: IOCL-2024-005\nSupplier: IOCL\nDate: 15/05/2024\nProduct: HSD\nQuantity: 100 drums\nRate: 18,500/drum\nTotal: 1,850,000\nDelivery: Kolkata Terminal', expectedQuantity: 20000, expectedUnit: 'L', description: 'Drums (200L each) - AI extracts as 20000 L' },
    ],
  },
  {
    name: 'Freight Transport',
    rawActivity: 'upstream transport',
    expectedCanonical: 'UPSTREAM_TRANSPORT',
    manualInputs: [
      { quantity: 1, unit: 'shipment', activityDate: '2024-01-15', scope: 3, ghgpCategory: 'Upstream Transportation', supplier: 'Blue Dart Express Ltd', facility: 'Pune Plant', description: 'Single shipment' },
      { quantity: 25, unit: 'shipment', activityDate: '2024-02-15', scope: 3, ghgpCategory: 'Upstream Transportation', supplier: 'Delhivery', facility: 'Bangalore Warehouse', description: 'Multiple shipments' },
      { quantity: 100, unit: 'shipment', activityDate: '2024-03-15', scope: 3, ghgpCategory: 'Upstream Transportation', supplier: 'VRL Logistics', facility: 'Chennai Port', description: 'Shipment count' },
      { quantity: 500, unit: 'shipment', activityDate: '2024-04-15', scope: 3, ghgpCategory: 'Upstream Transportation', supplier: 'Gati Ltd', facility: 'Hyderabad Hub', description: 'Shipment count' },
    ],
    documentTexts: [
      { text: 'Consignment Note: BD-2024-01-001\nCarrier: Blue Dart Express Ltd\nDate: 15/01/2024\nFrom: Mumbai Warehouse\nTo: Pune Plant\nShipments: 1\nWeight: 500 kg\nDistance: 150 km\nService: Express Surface', expectedQuantity: 1, expectedUnit: 'shipment', description: 'Single shipment' },
      { text: 'Consignment Note: DLV-2024-02-001\nCarrier: Delhivery\nDate: 15/02/2024\nFrom: Chennai Hub\nTo: Bangalore Warehouse\nShipments: 25\nTotal Weight: 12,500 kg\nAvg Distance: 350 km\nService: Surface', expectedQuantity: 25, expectedUnit: 'shipment', description: 'Multiple shipments' },
      { text: 'Freight Bill: VRL-2024-03-001\nCarrier: VRL Logistics\nDate: 15/03/2024\nFrom: Chennai Port\nTo: Hyderabad\nShipments: 100\nWeight: 20 tonne\nDistance: 500 km\nService: FTL', expectedQuantity: 100, expectedUnit: 'shipment', description: '100 shipments' },
      { text: 'Waybill: GATI-2024-04-001\nCarrier: Gati Ltd\nDate: 15/04/2024\nFrom: Hyderabad Hub\nTo: Vijayawada\nShipments: 500\nVehicle: 20ft Container\nService: Part Load', expectedQuantity: 500, expectedUnit: 'shipment', description: '500 shipments' },
    ],
  },
  {
    name: 'Business Air Travel',
    rawActivity: 'air travel',
    expectedCanonical: 'BUSINESS_TRAVEL_AIR',
    manualInputs: [
      { quantity: 1150, unit: 'km', activityDate: '2024-01-10', scope: 3, ghgpCategory: 'Business Travel', supplier: 'Air India', facility: 'Mumbai to Delhi', description: 'Domestic flight (1150 km)' },
      { quantity: 7200, unit: 'km', activityDate: '2024-02-10', scope: 3, ghgpCategory: 'Business Travel', supplier: 'Emirates', facility: 'Mumbai to Dubai', description: 'International short-haul (7200 km)' },
      { quantity: 14000, unit: 'km', activityDate: '2024-03-10', scope: 3, ghgpCategory: 'Business Travel', supplier: 'British Airways', facility: 'Mumbai to London', description: 'International long-haul (14000 km)' },
      { quantity: 500, unit: 'km', activityDate: '2024-04-10', scope: 3, ghgpCategory: 'Business Travel', supplier: 'IndiGo', facility: 'Bangalore to Chennai', description: 'Short domestic (500 km)' },
    ],
    documentTexts: [
      { text: 'Ticket No: AI-2024-01-001\nAirline: Air India\nDate: 10/01/2024\nFrom: Mumbai (BOM)\nTo: Delhi (DEL)\nDistance: 1,150 km\nClass: Economy\nPassenger: John Doe', expectedQuantity: 1150, expectedUnit: 'km', description: 'Domestic flight' },
      { text: 'Ticket No: EK-2024-02-001\nAirline: Emirates\nDate: 10/02/2024\nFrom: Mumbai (BOM)\nTo: Dubai (DXB)\nDistance: 7,200 km\nClass: Business\nPassenger: Jane Smith', expectedQuantity: 7200, expectedUnit: 'km', description: 'International short-haul' },
      { text: 'Ticket No: BA-2024-03-001\nAirline: British Airways\nDate: 10/03/2024\nFrom: Mumbai (BOM)\nTo: London (LHR)\nDistance: 14,000 km\nClass: Economy\nPassenger: Bob Wilson', expectedQuantity: 14000, expectedUnit: 'km', description: 'International long-haul' },
      { text: 'Ticket No: 6E-2024-04-001\nAirline: IndiGo\nDate: 10/04/2024\nFrom: Bangalore (BLR)\nTo: Chennai (MAA)\nDistance: 500 km\nClass: Economy\nPassenger: Alice Brown', expectedQuantity: 500, expectedUnit: 'km', description: 'Short domestic' },
    ],
  },
  {
    name: 'Waste Disposal',
    rawActivity: 'waste',
    expectedCanonical: 'WASTE_DISPOSAL',
    manualInputs: [
      { quantity: 500, unit: 'L', activityDate: '2024-01-05', scope: 3, ghgpCategory: 'Waste Treatment', supplier: 'Hazardous Waste Management Ltd', facility: 'Pune', description: 'Hazardous liquid waste (L)' },
      { quantity: 10000, unit: 'kg', activityDate: '2024-02-05', scope: 3, ghgpCategory: 'Waste Treatment', supplier: 'Eco Waste Solutions', facility: 'Mumbai', description: 'Solid waste (kg)' },
      { quantity: 25, unit: 'tonne', activityDate: '2024-03-05', scope: 3, ghgpCategory: 'Waste Treatment', supplier: 'Green Earth Recycling', facility: 'Bangalore', description: 'Tonne unit (converts to 25,000 kg)' },
      { quantity: 50000, unit: 'L', activityDate: '2024-04-05', scope: 3, ghgpCategory: 'Waste Treatment', supplier: 'Clean Water Treatment', facility: 'Chennai', description: 'Large volume liquid (L)' },
      { quantity: 100, unit: 'm3', activityDate: '2024-05-05', scope: 3, ghgpCategory: 'Waste Treatment', supplier: 'Industrial Waste Co', facility: 'Gujarat', description: 'Cubic meter (converts to 100,000 L)' },
    ],
    documentTexts: [
      { text: 'Manifest No: HWM-2024-001\nTransporter: Hazardous Waste Management Ltd\nDate: 05/01/2024\nWaste Type: Hazardous Liquid\nQuantity: 500 L\nFrom: Plot 42, MIDC Pune\nTo: TSDF Facility, Mumbai\nCategory: Schedule I Waste', expectedQuantity: 500, expectedUnit: 'L', description: 'Hazardous liquid L' },
      { text: 'Manifest No: EWS-2024-002\nTransporter: Eco Waste Solutions\nDate: 05/02/2024\nWaste Type: Industrial Solid Waste\nQuantity: 10,000 kg\nFrom: MIDC Mumbai\nTo: Landfill Site, Navi Mumbai\nCategory: Non-Hazardous', expectedQuantity: 10000, expectedUnit: 'L', description: 'Solid waste kg (AI extracts as L)' },
      { text: 'Manifest No: GER-2024-003\nTransporter: Green Earth Recycling\nDate: 05/03/2024\nWaste Type: Construction Debris\nQuantity: 25 tonne\nFrom: Whitefield, Bangalore\nTo: Recycling Facility\nCategory: C&D Waste', expectedQuantity: 25000, expectedUnit: 'L', description: 'Tonne converts to kg then L' },
      { text: 'Manifest No: CWT-2024-004\nTransporter: Clean Water Treatment\nDate: 05/04/2024\nWaste Type: Treated Effluent\nQuantity: 50,000 L\nFrom: SIPCOT, Chennai\nTo: CETP, Gummidipoondi\nCategory: Treated Water', expectedQuantity: 50000, expectedUnit: 'L', description: 'Large liquid volume' },
      { text: 'Manifest No: IWC-2024-005\nTransporter: Industrial Waste Co\nDate: 05/05/2024\nWaste Type: Liquid Waste\nQuantity: 100 m3\nFrom: GIDC, Gujarat\nTo: Treatment Plant\nCategory: Industrial Liquid', expectedQuantity: 100000, expectedUnit: 'L', description: 'm3 converts to L' },
    ],
  },
];

interface TestResult {
  testCase: string;
  subTest: string;
  manualPass: boolean;
  aiPass: boolean;
  activityMatch: boolean;
  quantityMatch: boolean;
  unitMatch: boolean;
  overallPass: boolean;
  manualActivityType?: string;
  manualQuantity?: number;
  manualUnit?: string;
  aiActivityType?: string;
  aiQuantity?: number;
  aiUnit?: string;
  errors: string[];
}

async function runSubTest(
  normalizationEngine: any,
  twoPassExtractor: any,
  testContext: any,
  manualInput: any,
  docText: any,
  testCaseName: string,
  subTestDesc: string,
  rawActivity: string,
  expectedCanonical: string
): Promise<TestResult> {
  const errors: string[] = [];
  
  // Manual Entry Normalization
  const manualNormResult = await normalizationEngine.normalize({
    date: manualInput.activityDate,
    activity: rawActivity,
    quantity: manualInput.quantity,
    unit: manualInput.unit,
    scope: manualInput.scope,
    category: manualInput.ghgpCategory,
    methodologyId: 'GHG_PROTOCOL_CORPORATE',
    methodologyVersion: '2015',
    qualityTier: 'ESTIMATED',
    evidenceIds: [],
    facilityId: manualInput.facility || '',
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
  
  const manualPass = manualNormResult.success;
  if (!manualPass) {
    errors.push(`Manual: ${manualNormResult.errors.map((e: any) => e.message).join(', ')}`);
  }
  
  // CSV/AI Extraction
  const classification = await classifyDocumentML(docText.text, 'text/plain', { hasText: true });
  const result = await twoPassExtractor.extract(docText.text, classification, testContext);
  const aiPass = result.finalActivities.length > 0;
  
  let activityMatch = false;
  let quantityMatch = false;
  let unitMatch = false;
  let manualActivityType = '';
  let manualQuantity = 0;
  let manualUnit = '';
  let aiActivityType = '';
  let aiQuantity = 0;
  let aiUnit = '';
  
  if (manualPass && manualNormResult.activity && aiPass) {
    const manualAct = manualNormResult.activity;
    const aiAct = result.finalActivities[0];
    
    manualActivityType = manualAct.activityType;
    manualQuantity = manualAct.normalizedQuantity.toNumber();
    manualUnit = manualAct.normalizedUnit;
    aiActivityType = aiAct.classification.activityType;
    aiQuantity = aiAct.reconstructedActivity.fields.quantity?.value || 0;
    aiUnit = aiAct.reconstructedActivity.fields.unit?.value || '';
    
    activityMatch = manualAct.activityType === aiAct.classification.activityType;
    quantityMatch = manualAct.normalizedQuantity.toString() === String(aiAct.reconstructedActivity.fields.quantity?.value);
    unitMatch = manualAct.normalizedUnit.toLowerCase() === String(aiAct.reconstructedActivity.fields.unit?.value).toLowerCase();
    
    if (!activityMatch) errors.push(`Activity type mismatch: Manual=${manualAct.activityType}, AI=${aiAct.classification.activityType} (expected ${expectedCanonical})`);
    if (!quantityMatch) errors.push(`Quantity mismatch: Manual=${manualAct.normalizedQuantity}, AI=${aiAct.reconstructedActivity.fields.quantity?.value}`);
    if (!unitMatch) errors.push(`Unit mismatch: Manual=${manualAct.normalizedUnit}, AI=${aiAct.reconstructedActivity.fields.unit?.value}`);
  } else if (!aiPass) {
    errors.push('AI extraction returned no activities');
  } else if (!manualPass) {
    // already handled above
  }
  
  const overallPass = manualPass && aiPass && activityMatch && quantityMatch && unitMatch;
  
  return {
    testCase: testCaseName,
    subTest: subTestDesc,
    manualPass,
    aiPass,
    activityMatch,
    quantityMatch,
    unitMatch,
    overallPass,
    manualActivityType,
    manualQuantity,
    manualUnit,
    aiActivityType,
    aiQuantity,
    aiUnit,
    errors,
  };
}

async function main() {
  console.log('═══════════════════════════════════════════════════════════════');
  console.log('  FOCUSED CROSS-INGESTION EQUIVALENCE TEST');
  console.log('  Testing 5 Activity Types with Mock Provider Support');
  console.log('═══════════════════════════════════════════════════════════════\n');
  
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
  
  const allResults: TestResult[] = [];
  let totalTests = 0;
  let passedTests = 0;
  
  for (const testCase of FOCUSED_TEST_CASES) {
    console.log(`\n┌─────────────────────────────────────────────────────────────┐`);
    console.log(`│  ${testCase.name} (${testCase.expectedCanonical})`);
    console.log(`│  Manual raw activity: "${testCase.rawActivity}"`);
    console.log(`└─────────────────────────────────────────────────────────────┘`);
    
    for (let i = 0; i < testCase.manualInputs.length; i++) {
      const manualInput = testCase.manualInputs[i];
      for (let j = 0; j < testCase.documentTexts.length; j++) {
        const docText = testCase.documentTexts[j];
        totalTests++;
        
        console.log(`\n  Test ${totalTests}: ${manualInput.description} ↔ ${docText.description}`);
        
        const result = await runSubTest(
          normalizationEngine,
          twoPassExtractor,
          testContext,
          manualInput,
          docText,
          testCase.name,
          `${manualInput.description} vs ${docText.description}`,
          testCase.rawActivity,
          testCase.expectedCanonical
        );
        
        allResults.push(result);
        
        if (result.overallPass) {
          passedTests++;
          console.log(`    ✓ PASS - Activity: ${result.activityMatch?'✓':'✗'} Qty: ${result.quantityMatch?'✓':'✗'} Unit: ${result.unitMatch?'✓':'✗'}`);
          if (result.manualQuantity !== result.aiQuantity || result.manualUnit !== result.aiUnit) {
            console.log(`      Manual: ${result.manualQuantity} ${result.manualUnit} | AI: ${result.aiQuantity} ${result.aiUnit}`);
          }
        } else {
          console.log(`    ✗ FAIL - ${result.errors.join('; ')}`);
          if (result.manualActivityType) {
            console.log(`      Manual: ${result.manualActivityType} ${result.manualQuantity} ${result.manualUnit} | AI: ${result.aiActivityType} ${result.aiQuantity} ${result.aiUnit}`);
          }
        }
      }
    }
  }
  
  // Summary by Activity Type
  console.log('\n═══════════════════════════════════════════════════════════════');
  console.log('  SUMMARY BY ACTIVITY TYPE');
  console.log('═══════════════════════════════════════════════════════════════\n');
  
  const byActivity: Record<string, { total: number; passed: number; failed: number }> = {};
  
  for (const result of allResults) {
    if (!byActivity[result.testCase]) {
      byActivity[result.testCase] = { total: 0, passed: 0, failed: 0 };
    }
    byActivity[result.testCase].total++;
    if (result.overallPass) {
      byActivity[result.testCase].passed++;
    } else {
      byActivity[result.testCase].failed++;
    }
  }
  
  for (const [activity, stats] of Object.entries(byActivity)) {
    const rate = ((stats.passed / stats.total) * 100).toFixed(1);
    const status = stats.failed === 0 ? '✓' : '✗';
    console.log(`  ${status} ${activity}: ${stats.passed}/${stats.total} passed (${rate}%)`);
  }
  
  // Overall Summary
  console.log('\n═══════════════════════════════════════════════════════════════');
  console.log('  OVERALL SUMMARY');
  console.log('═══════════════════════════════════════════════════════════════\n');
  
  const overallRate = ((passedTests / totalTests) * 100).toFixed(1);
  console.log(`  Total Sub-Tests: ${totalTests}`);
  console.log(`  Passed: ${passedTests}`);
  console.log(`  Failed: ${totalTests - passedTests}`);
  console.log(`  Success Rate: ${overallRate}%`);
  
  if (passedTests === totalTests) {
    console.log('\n  ✓ ALL TESTS PASSED - EQUIVALENCE PROVEN FOR SUPPORTED TYPES');
  } else {
    console.log('\n  ✗ SOME TESTS FAILED');
    console.log('\n  Failed Tests Detail:');
    for (const result of allResults.filter(r => !r.overallPass)) {
      console.log(`    - ${result.testCase}: ${result.subTest}`);
      for (const err of result.errors) {
        console.log(`      → ${err}`);
      }
    }
  }
  
  // Test Coverage Matrix
  console.log('\n═══════════════════════════════════════════════════════════════');
  console.log('  TEST COVERAGE MATRIX');
  console.log('═══════════════════════════════════════════════════════════════\n');
  
  console.log('  Activity Type              | Manual Cases | Doc Cases | Total Tests | Pass Rate');
  console.log('  ───────────────────────────┼──────────────┼───────────┼─────────────┼──────────');
  for (const [activity, stats] of Object.entries(byActivity)) {
    const testCase = FOCUSED_TEST_CASES.find(t => t.name === activity);
    const manualCases = testCase?.manualInputs.length || 0;
    const docCases = testCase?.documentTexts.length || 0;
    const rate = ((stats.passed / stats.total) * 100).toFixed(1);
    console.log(`  ${activity.padEnd(27)} | ${String(manualCases).padStart(12)} | ${String(docCases).padStart(9)} | ${String(stats.total).padStart(11)} | ${rate.padStart(7)}%`);
  }
  
  // Unit Conversion Validation
  console.log('\n═══════════════════════════════════════════════════════════════');
  console.log('  UNIT CONVERSION VALIDATION (Cross-unit tests that PASSED)');
  console.log('═══════════════════════════════════════════════════════════════\n');
  
  const unitConversionTests = allResults.filter(r => 
    r.overallPass && r.manualUnit !== r.aiUnit
  );
  
  if (unitConversionTests.length > 0) {
    console.log('  Tests where manual and AI used DIFFERENT units but matched after normalization:');
    for (const t of unitConversionTests) {
      console.log(`    ✓ ${t.testCase}: Manual ${t.manualQuantity} ${t.manualUnit} ↔ AI ${t.aiQuantity} ${t.aiUnit}`);
    }
  } else {
    console.log('  No cross-unit conversion matches in this run');
  }
  
  // Same unit tests
  const sameUnitTests = allResults.filter(r => 
    r.overallPass && r.manualUnit.toLowerCase() === r.aiUnit.toLowerCase()
  );
  
  if (sameUnitTests.length > 0) {
    console.log('\n  Tests where manual and AI used SAME units:');
    for (const t of sameUnitTests) {
      console.log(`    ✓ ${t.testCase}: ${t.manualQuantity} ${t.manualUnit} (both)`);
    }
  }
  
  console.log('\n═══════════════════════════════════════════════════════════════');
  console.log('  TEST COMPLETE');
  console.log('═══════════════════════════════════════════════════════════════\n');
  
  process.exit(passedTests === totalTests ? 0 : 1);
}

main().catch(console.error);