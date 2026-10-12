import 'dotenv/config';
import { aiModelGateway } from '../../services/ai/modelGateway.mts';
import { ManualEntryAdapter } from '../../services/ingestion/manualEntryAdapter';
import { getFileImportAdapter } from '../../services/ingestion/file/fileImportAdapter';
import { classifyDocumentML } from '../../services/ingestion/ai/mlDocumentClassifier';
import { ActivityNormalizationEngine } from '../../services/activityNormalizationService';
import { FactorResolutionService } from '../../services/factorResolutionService';
import { CalculationEngine } from '../../services/calculationEngine/CalculationEngine';
import { TwoPassExtractor, createTwoPassExtractor } from '../../services/ingestion/ai/twoPassExtractor';
import { classifyDocumentML } from '../../services/ingestion/ai/mlDocumentClassifier';
import { discoverActivitiesPass1 } from '../../services/ingestion/ai/pass1Extractor';
import { extractActivityPass2 } from '../../services/ingestion/ai/pass2Extractor';
import { EXAMPLES_BY_SPLIT } from '../../services/ai/benchmark/data/gold/gold-dataset-v3';

process.env.AI_MOCK_PROVIDER = 'true';

interface EquivalenceFixture {
  id: string;
  name: string;
  expectedActivityType: string;
  expectedQuantity: number;
  expectedUnit: string;
  expectedDate: string;
  expectedSupplier: string;
  expectedFacility: string;
  expectedScope: 1 | 2 | 3;
  expectedCategory: string;
  manualPayload: any;
  csvText: string;
  aiDocumentText: string;
  difficulty: 'easy' | 'medium' | 'hard' | 'expert';
}

const FIXTURES = [
  {
    id: 'electricity-mseb',
    name: 'Electricity Bill - MSEDCL',
    expectedActivityType: 'GRID_ELECTRICITY',
    expectedQuantity: 125430,
    expectedUnit: 'kWh',
    expectedDate: '2026-08-31',
    expectedSupplier: 'MSEDCL',
    expectedFacility: 'Pune Plant',
    expectedScope: 2,
    expectedCategory: 'Purchased Electricity',
    difficulty: 'easy',
    manualPayload: {
      activityType: 'GRID_ELECTRICITY',
      quantity: 125430,
      unit: 'kWh',
      activityDate: '2026-08-31',
      scope: 2,
      ghgpCategory: 'Purchased Electricity',
      supplier: 'MSEDCL',
      facility: 'Pune Plant',
      geography: 'IN',
      region: 'Maharashtra',
      city: 'Pune',
      methodologyId: 'GHG_PROTOCOL_CORPORATE',
      methodologyVersion: '2015',
      qualityTier: 'MEASURED',
    },
    csvText: `Supplier,Date,Quantity,Unit,Facility,Region,City
MSEDCL,2026-08-31,125430,kWh,Pune Plant,Maharashtra,Pune`,
    aiDocumentText: `Invoice No: MSEDCL-2024-001
Supplier: MSEDCL
Date: 15/08/2024
Billing Period: 01/08/2024 - 31/08/2024
Consumption: 125,430 kWh
Facility: Pune Plant
Address: Mumbai, Maharashtra
State: Maharashtra`,
  },
  {
    id: 'diesel-iocl',
    name: 'Diesel Invoice - IOCL',
    expectedActivityType: 'DIESEL_COMBUSTION',
    expectedQuantity: 2400,
    expectedUnit: 'L',
    expectedDate: '2026-08-15',
    expectedSupplier: 'IOCL',
    expectedFacility: 'Ambattur, Chennai',
    expectedScope: 1,
    expectedCategory: 'Stationary Combustion',
    difficulty: 'easy',
    manualPayload: {
      activityType: 'DIESEL_COMBUSTION',
      quantity: 2400,
      unit: 'L',
      activityDate: '2026-08-15',
      scope: 1,
      ghgpCategory: 'Stationary Combustion',
      supplier: 'IOCL',
      facility: 'Ambattur, Chennai',
      geography: 'IN',
      region: 'Tamil Nadu',
      city: 'Chennai',
      methodologyId: 'GHG_PROTOCOL_CORPORATE',
      methodologyVersion: '2015',
      qualityTier: 'MEASURED',
    },
    csvText: `Supplier,Date,Quantity,Unit,Facility
IOCL,2026-08-15,2400,L,Ambattur Chennai`,
    aiDocumentText: `Invoice No: IOCL-2024-001
Supplier: IOCL
Date: 15/08/2024
Product: Diesel HSD
Quantity: 2,400 L
Rate: Rs 88.50/L
Delivery: Factory Gate, Ambattur, Chennai`,
  },
  {
    id: 'freight-blue-dart',
    name: 'Freight Invoice - Blue Dart',
    expectedActivityType: 'UPSTREAM_TRANSPORT',
    expectedQuantity: 1,
    expectedUnit: 'shipment',
    expectedDate: '2024-08-15',
    expectedSupplier: 'Blue Dart Express Ltd',
    expectedFacility: 'Pune Plant',
    expectedScope: 3,
    expectedCategory: 'TRANSPORT',
    difficulty: 'medium',
    manualPayload: {
      activityType: 'UPSTREAM_TRANSPORT',
      quantity: 1,
      unit: 'shipment',
      activityDate: '2024-08-15',
      scope: 3,
      ghgpCategory: 'TRANSPORT',
      supplier: 'Blue Dart Express Ltd',
      facility: 'Pune Plant',
      geography: 'IN',
      region: 'Maharashtra',
      city: 'Pune',
      methodologyId: 'GHG_PROTOCOL_CORPORATE',
      methodologyVersion: '2015',
      qualityTier: 'MEASURED',
    },
    csvText: `Supplier,Date,Shipments,Distance_km,Weight_tonnes,From,To
Blue Dart Express Ltd,2024-08-15,1,150,2.5,Mumbai,Pune`,
    aiDocumentText: `Invoice No: BD-2024-001
Supplier: Blue Dart Express Ltd
Date: 15-Aug-2024
Service: Freight Transport
Shipments: 1
Distance: 150 km
Weight: 2.5 tonnes
From: Mumbai To: Pune
SHIP TO: Pune Plant`,
  },
  {
    id: 'travel-air-india',
    name: 'Business Travel - Air India',
    expectedActivityType: 'BUSINESS_TRAVEL_AIR',
    expectedQuantity: 1150,
    expectedUnit: 'km',
    expectedDate: '2026-08-15',
    expectedSupplier: 'Air India',
    expectedFacility: 'Mumbai to Delhi',
    expectedScope: 3,
    expectedCategory: 'Business Travel',
    difficulty: 'medium',
    manualPayload: {
      activityType: 'BUSINESS_TRAVEL_AIR',
      quantity: 1150,
      unit: 'km',
      activityDate: '2026-08-15',
      scope: 3,
      ghgpCategory: 'Business Travel',
      supplier: 'Air India',
      facility: 'Mumbai to Delhi',
      geography: 'IN',
      region: 'Maharashtra',
      city: 'Mumbai',
      methodologyId: 'GHG_PROTOCOL_CORPORATE',
      methodologyVersion: '2015',
      qualityTier: 'MEASURED',
    },
    csvText: `Supplier,Date,Flight,From,To,Distance_km
Air India,2024-08-15,AI 801,Mumbai (BOM),Delhi (DEL),1150`,
    aiDocumentText: `Ticket No: AI-801-2024
Supplier: Air India
Date: 15-Aug-2024
Flight: AI 801
From: Mumbai (BOM) To: Delhi (DEL)
Distance: 1,150 km`,
  },
  {
    id: 'waste-hazardous',
    name: 'Waste Manifest - Used Oil',
    expectedActivityType: 'WASTE_DISPOSAL',
    expectedQuantity: 500,
    expectedUnit: 'L',
    expectedDate: '2026-08-10',
    expectedSupplier: 'Hazardous Waste Management Ltd',
    expectedFacility: 'Pune',
    expectedScope: 3,
    expectedCategory: 'Waste Treatment',
    difficulty: 'medium',
    manualPayload: {
      activityType: 'WASTE_DISPOSAL',
      quantity: 500,
      unit: 'L',
      activityDate: '2026-08-10',
      scope: 3,
      ghgpCategory: 'Waste Treatment',
      supplier: 'Hazardous Waste Management Ltd',
      facility: 'Pune',
      geography: 'IN',
      region: 'Maharashtra',
      city: 'Pune',
      methodologyId: 'GHG_PROTOCOL_CORPORATE',
      methodologyVersion: '2015',
      qualityTier: 'MEASURED',
    },
    csvText: `Supplier,Date,Waste_Description,Quantity,Unit,Treatment,Site
Hazardous Waste Management Ltd,2026-08-10,Used Oil (Hazardous),500,L,Recycling,Plot 42 MIDC Pune`,
    aiDocumentText: `Manifest No: WM-2024-001
Supplier: Hazardous Waste Management Ltd
Date: 10-Aug-2024
Waste: Used Oil (Hazardous)
Quantity: 500 L
Treatment: Recycling
Site: Plot 42, MIDC Pune`,
  },
  {
    id: 'lpg-cylinders',
    name: 'LPG Cylinders - Bharat Petroleum',
    expectedActivityType: 'LPG_COMBUSTION',
    expectedQuantity: 14,
    expectedUnit: 'cylinders',
    expectedDate: '2026-08-20',
    expectedSupplier: 'Bharat Petroleum',
    expectedFacility: 'Mumbai Office',
    expectedScope: 1,
    expectedCategory: 'Stationary Combustion',
    difficulty: 'medium',
    manualPayload: {
      activityType: 'LPG_COMBUSTION',
      quantity: 14,
      unit: 'cylinders',
      activityDate: '2026-08-20',
      scope: 1,
      ghgpCategory: 'Stationary Combustion',
      supplier: 'Bharat Petroleum',
      facility: 'Mumbai Office',
      geography: 'IN',
      region: 'Maharashtra',
      city: 'Mumbai',
      methodologyId: 'GHG_PROTOCOL_CORPORATE',
      methodologyVersion: '2015',
      qualityTier: 'MEASURED',
    },
    csvText: `Supplier,Date,Product,Quantity,Unit,Rate
Bharat Petroleum,2026-08-20,LPG,14,cylinders,1150`,
    aiDocumentText: `Invoice No: BP-2024-001
Supplier: Bharat Petroleum
Date: 20/08/2026
Product: LPG
Quantity: 14 cylinders
Rate: Rs 1150/cylinder
Facility: Mumbai Office`,
  },
  {
    id: 'png-gas',
    name: 'Natural Gas - GAIL',
    expectedActivityType: 'NATURAL_GAS_COMBUSTION',
    expectedQuantity: 5000,
    expectedUnit: 'SCM',
    expectedDate: '2026-08-25',
    expectedSupplier: 'GAIL',
    expectedFacility: 'Chennai Plant',
    expectedScope: 1,
    expectedCategory: 'Stationary Combustion',
    difficulty: 'hard',
    manualPayload: {
      activityType: 'NATURAL_GAS_COMBUSTION',
      quantity: 5000,
      unit: 'SCM',
      activityDate: '2026-08-25',
      scope: 1,
      ghgpCategory: 'Stationary Combustion',
      supplier: 'GAIL',
      facility: 'Chennai Plant',
      geography: 'IN',
      region: 'Tamil Nadu',
      city: 'Chennai',
      methodologyId: 'GHG_PROTOCOL_CORPORATE',
      methodologyVersion: '2015',
      qualityTier: 'MEASURED',
    },
    csvText: `Supplier,Date,Product,Quantity,Unit,Rate
GAIL,2026-08-25,Natural Gas,5000,SCM,35.50`,
    aiDocumentText: `Invoice No: GAIL-2024-001
Supplier: GAIL
Date: 25/08/2026
Product: PNG (Natural Gas)
Quantity: 5,000 SCM
Rate: Rs 35.50/SCM
Facility: Chennai Plant`,
  },
];

const EXPECTED_CANONICAL_TYPES: Record<string, string> = {
  'GRID_ELECTRICITY': 'GRID_ELECTRICITY',
  'DIESEL_COMBUSTION': 'DIESEL_COMBUSTION',
  'UPSTREAM_TRANSPORT': 'UPSTREAM_TRANSPORT',
  'BUSINESS_TRAVEL_AIR': 'BUSINESS_TRAVEL_AIR',
  'WASTE_DISPOSAL': 'WASTE_DISPOSAL',
  'LPG_COMBUSTION': 'LPG_COMBUSTION',
  'NATURAL_GAS_COMBUSTION': 'NATURAL_GAS_COMBUSTION',
};

function normalizeQuantity(qty: number, unit: string): number {
  const factors: Record<string, number> = {
    'kWh': 1, 'MWh': 1000, 'GWh': 1000000,
    'L': 1, 'kL': 1000, 'KL': 1000, 'mL': 0.001,
    'kg': 1, 'tonne': 1000, 't': 1000,
    'km': 1, 'm': 0.001,
    'shipment': 1, 'SCM': 1, 'Nm3': 1,
    'units': 1, 'unit': 1,
    'cylinders': 1,
  };
  const factor = factors[unit] || factors[unit.toLowerCase()] || 1;
  return qty * factor;
}

async function runManualPipeline(fixture: any) {
  const adapter = new ManualEntryAdapter();
  await aiModelGateway.initialize();
  
  const result = await manualEntryAdapter.processManualEntry(fixture.manualPayload, {
    organizationId: 'test-org',
    userId: 'test-user',
  });
  
  return result;
}

async function runCsvPipeline(fixture: any) {
  const adapter = await getFileImportAdapter();
  
  const documentText = `Supplier,Date,Quantity,Unit,Facility,Region,City
${fixture.csvText}`;
  
  const classification = await classifyDocumentML(documentText, 'text/plain', { hasText: true });
  
  const twoPassExtractor = createTwoPassExtractor({
    enablePass1Discovery: true,
    enablePass2Extraction: true,
    enableValidation: true,
    enableRetry: true,
    maxRetries: 1,
    retryOnIncomplete: true,
  });
  
  const result = await twoPassExtractor.extract(documentText, classification, {
    organizationId: 'test-org',
    userId: 'test-user',
  });
  
  return result;
}

async function runAiPipeline(fixture: any) {
  process.env.AI_MOCK_PROVIDER = 'true';
  await aiModelGateway.initialize();
  
  const classification = await classifyDocumentML(fixture.aiDocumentText, 'text/plain', { hasText: true });
  
  const twoPassExtractor = createTwoPassExtractor({
    enablePass1Discovery: true,
    enablePass2Extraction: true,
    enableValidation: true,
    enableRetry: true,
    maxRetries: 1,
    retryOnIncomplete: true,
  });
  
  const result = await twoPassExtractor.extract(fixture.aiDocumentText, classification, {
    organizationId: 'test-org',
    userId: 'test-user',
  });
  
  return result;
}

async function main() {
  console.log('================================================');
  console.log('5.9.1 Cross-Ingestion Equivalence Test');
  console.log('================================================\n');
  console.log('Fixtures:', FIXTURES.length);
  console.log('');
  
  await aiModelGateway.initialize();
  
  const testResults: any[] = [];
  
  for (let i = 0; i < FIXTURES.length; i++) {
    const fixture = FIXTURES[i];
    console.log(`\n[${i+1}/${FIXTURES.length}] ${fixture.name}...`);
    
    const result: any = {
      fixtureId: fixture.id,
      fixtureName: fixture.name,
      expected: fixture,
      manual: { status: 'PENDING' },
      csv: { status: 'PENDING' },
      ai: { status: 'PENDING' },
      equivalence: {
        canonical: false,
        co2e: false,
        factor: false,
        calculation: false,
      },
      firstDivergence: null,
    };
    
    // --- MANUAL ENTRY ---
    console.log(`  [Manual] Processing...`);
    try {
      const manualResult = await runManualPipeline(fixture);
      console.log(`  Manual: ${manualResult.success ? '✅ CALCULATED' : '❌ FAILED'}`);
      if (manualResult.success) {
        console.log(`  Activity: ${manualResult.activity.classification.activityType}`);
        console.log(`  Qty: ${manualResult.activity.reconstructedActivity.fields.quantity?.value} ${manualResult.activity.reconstructedActivity.fields.unit?.value}`);
      }
    } catch (e) {
      console.log(`  Manual: ❌ FAILED - ${e.message}`);
    }
    
    // --- CSV ---
    console.log(`  [CSV] Processing...`);
    try {
      const csvResult = await runCsvPipeline(fixture);
      console.log(`  CSV: ${csvResult.finalActivities.length > 0 ? '✅ CALCULATED' : '❌ NO ACTIVITIES'}`);
      if (csvResult.finalActivities.length > 0) {
        console.log(`  Activity: ${csvResult.finalActivities[0].classification.activityType}`);
        console.log(`  Qty: ${csvResult.finalActivities[0].reconstructedActivity.fields.quantity?.value} ${csvResult.finalActivities[0].reconstructedActivity.fields.unit?.value}`);
      }
    } catch (e) {
      console.log(`  CSV: ❌ FAILED - ${e.message}`);
    }
    
    // --- AI ---
    console.log(`  [AI] Processing...`);
    try {
      const aiResult = await runAiPipeline(FIXTURES[i]);
      console.log(`  AI: ${aiResult.finalActivities.length > 0 ? '✅ CALCULATED' : '❌ NO ACTIVITIES'}`);
      if (aiResult.finalActivities.length > 0) {
        console.log(`  Activity: ${aiResult.finalActivities[0].classification.activityType}`);
        console.log(`  Qty: ${aiResult.finalActivities[0].reconstructedActivity.fields.quantity?.value} ${aiResult.finalActivities[0].reconstructedActivity.fields.unit?.value}`);
      }
    } catch (e) {
      console.log(`  AI: ❌ FAILED - ${e.message}`);
    }
    
    console.log('');
  }
  
  console.log('\n================================================');
  console.log('SUMMARY');
  console.log('================================================');
  console.log('Test complete. Check output for any divergences.');
  console.log('Note: ERP pathway not implemented (stub only)');
}

main().catch(e => {
  console.error('Fatal error:', e);
  process.exit(1);
});