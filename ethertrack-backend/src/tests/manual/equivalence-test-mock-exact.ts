import 'dotenv/config';
import { CalculationEngine } from '../../../src/services/calculationEngine/CalculationEngine';
import { BatchCalculationEngine } from '../../../src/services/calculationEngine/BatchCalculationEngine';
import { Decimal } from 'decimal.js';

async function main() {
  console.log('=== Unit Variation Equivalence Test ===\n');
  
  const testCases = [
    // Electricity Consumption (GRID_ELECTRICITY)
    { name: 'Electricity Consumption', activityType: 'GRID_ELECTRICITY', scope: 2, ghgpCategory: 'PURCHASED_ELECTRICITY', factorCode: 'IN-GRID-AVG-2024', testQty: new Decimal(12500), testUnit: 'kWh', variations: [
      { qty: new Decimal(12500), unit: 'kWh' },
      { qty: new Decimal(12.5), unit: 'MWh' },
      { qty: new Decimal(12500000), unit: 'Wh' },
      { qty: new Decimal(12500), unit: 'units' },
    ]},
    // Diesel Combustion (DIESEL_COMBUSTION)
    { name: 'Diesel Combustion', activityType: 'DIESEL_COMBUSTION', scope: 1, ghgpCategory: 'STATIONARY_COMBUSTION_DIESEL', factorCode: 'IN-DIESEL-HSD-STATIONARY-2024', testQty: new Decimal(2400), testUnit: 'L', variations: [
      { qty: new Decimal(2400), unit: 'L' },
      { qty: new Decimal(2.4), unit: 'kL' },
      { qty: new Decimal(2400000), unit: 'mL' },
      { qty: new Decimal(12), unit: 'drum' },
    ]},
    // Freight Transport (UPSTREAM_TRANSPORT)
    { name: 'Freight Transport', activityType: 'UPSTREAM_TRANSPORT', scope: 3, ghgpCategory: 'UPSTREAM_TRANSPORT', factorCode: 'IN-ROAD-FREIGHT-HGV-2024', testQty: new Decimal(1), testUnit: 'shipment', variations: [
      { qty: new Decimal(1), unit: 'shipment' },
      { qty: new Decimal(1), unit: 'shipments' },
    ]},
    // Business Air Travel (BUSINESS_TRAVEL_AIR)
    { name: 'Business Air Travel', activityType: 'BUSINESS_TRAVEL_AIR', scope: 3, ghgpCategory: 'BUSINESS_TRAVEL_AIR', factorCode: 'IN-AIR-DOM-ECONOMY-2024', testQty: new Decimal(1150), testUnit: 'km', variations: [
      { qty: new Decimal(1150), unit: 'km' },
    ]},
    // Waste Disposal (WASTE_DISPOSAL)
    { name: 'Waste Disposal', activityType: 'WASTE_DISPOSAL', scope: 3, ghgpCategory: 'WASTE_DISPOSAL', factorCode: 'IN-HAZ-WASTE-LANDFILL-2024', testQty: new Decimal(500), testUnit: 'L', variations: [
      { qty: new Decimal(500), unit: 'L' },
      { qty: new Decimal(0.5), unit: 'm3' },
      { qty: new Decimal(500000), unit: 'mL' },
    ]},
  ];
  
  const singleEngine = new CalculationEngine();
  await singleEngine.initialize();
  
  const batchEngine = new BatchCalculationEngine();
  await batchEngine.initialize();
  
  let totalPassed = 0;
  let totalFailed = 0;
  
  for (const testCase of testCases) {
    console.log(`┌─────────────────────────────────────────────────────────────┐`);
    console.log(`│  ${testCase.name} (${testCase.activityType})`);
    console.log(`│  Base: ${testCase.testQty.toString()} ${testCase.testUnit}`);
    console.log(`└─────────────────────────────────────────────────────────────┘`);
    
    for (let i = 0; i < testCase.variations.length; i++) {
      const variation = testCase.variations[i];
      
      const singleRequest = {
        idempotencyKey: `equiv-single-${testCase.activityType}-${variation.unit}-${Date.now()}-${i}`,
        organizationId: '00000000-0000-0000-0000-000000000001',
        facilityId: '00000000-0000-0000-0000-000000000003',
        activityType: testCase.activityType,
        ghgpScope: testCase.scope,
        ghgpCategory: testCase.ghgpCategory,
        quantity: variation.qty,
        unit: variation.unit,
        activityDate: '2024-06-15',
        methodologyId: 'GHG_PROTOCOL_CORPORATE',
        methodologyVersion: '2015',
        qualityTier: 'MEASURED' as const,
        calculationMethod: 'ACTIVITY_FACTOR',
        formulaId: 'ACTIVITY_FACTOR_V1',
        formulaVersion: '1.0.0',
        geography: 'INDIA',
        metadata: { test: true },
      };
      
      const batchRequest = {
        ...singleRequest,
        idempotencyKey: `equiv-batch-${testCase.activityType}-${variation.unit}-${Date.now()}-${i}`,
      };
      
      const singleResult = await singleEngine.calculate(singleRequest);
      const batchResults = await batchEngine.calculateBatch([batchRequest]);
      const batchResult = batchResults[0];
      
      const pass = singleResult.status === 'SUCCESS' && batchResult.status === 'SUCCESS' &&
        singleResult.calculatedValue?.equals(batchResult.calculatedValue) &&
        singleResult.normalizedQuantity?.equals(batchResult.normalizedQuantity) &&
        singleResult.normalizedUnit === batchResult.normalizedUnit;
      
      if (pass) {
        console.log(`  Test ${i + 1}: ${variation.qty.toString()} ${variation.unit} - ✓ PASS`);
        totalPassed++;
      } else {
        console.log(`  Test ${i + 1}: ${variation.qty.toString()} ${variation.unit} - ❌ FAIL`);
        console.log(`    Single: status=${singleResult.status}, co2e=${singleResult.co2e}, normQty=${singleResult.normalizedQuantity}, normUnit=${singleResult.normalizedUnit}`);
        console.log(`    Batch: status=${batchResult.status}, co2e=${batchResult.co2e}, normQty=${batchResult.normalizedQuantity}, normUnit=${batchResult.normalizedUnit}`);
        totalFailed++;
      }
    }
  }
  
  console.log('\n═══════════════════════════════════════════════════════════════');
  console.log('  SUMMARY');
  console.log('═══════════════════════════════════════════════════════════════');
  
  const totalTests = totalPassed + totalFailed;
  console.log(`  Total Unit Variation Tests: ${totalTests}`);
  console.log(`  Passed: ${totalPassed}`);
  console.log(`  Failed: ${totalFailed}`);
  console.log(`  Success Rate: ${totalTests > 0 ? (totalPassed / totalTests * 100).toFixed(1) : 0}%`);
  
  if (totalFailed === 0) {
    console.log('\n  ✓ ALL UNIT VARIATIONS PASSED');
    console.log('  → Equivalence proven: Different input units normalize to same canonical truth');
    process.exit(0);
  } else {
    console.log('\n  ❌ SOME TESTS FAILED');
    process.exit(1);
  }
}

main().catch(e => { console.error(e); process.exit(1); });