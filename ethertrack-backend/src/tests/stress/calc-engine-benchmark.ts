import 'dotenv/config';
import { CalculationEngine } from '../../../src/services/calculationEngine/CalculationEngine';
import { Decimal } from 'decimal.js';
import { safeQuery, pool } from '../../../db/pool.js';

async function main() {
  console.log('=== Testing CalculationEngine batch ===\n');
  
  const engine = new CalculationEngine();
  await engine.initialize();
  
  // Pre-warm
  const warmupRequest = {
    idempotencyKey: `warmup-${Date.now()}`,
    organizationId: '00000000-0000-0000-0000-000000000001',
    facilityId: '00000000-0000-0000-0000-000000000003',
    activityType: 'GRID_ELECTRICITY',
    ghgpScope: 2 as const,
    ghgpCategory: 'PURCHASED_ELECTRICITY',
    quantity: new Decimal(1000),
    unit: 'kWh',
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
  
  await engine.calculate(warmupRequest);
  console.log('Warmup complete');
  
  // Test 100 calculations
  const startTime = Date.now();
  let successCount = 0;
  let errorCount = 0;
  
  for (let i = 0; i < 100; i++) {
    try {
      const request = {
        idempotencyKey: `perf-test-${Date.now()}-${i}`,
        organizationId: '00000000-0000-0000-0000-000000000001',
        facilityId: '00000000-0000-0000-0000-000000000003',
        activityType: 'GRID_ELECTRICITY',
        ghgpScope: 2 as const,
        ghgpCategory: 'PURCHASED_ELECTRICITY',
        quantity: new Decimal(1000 + Math.random() * 10000),
        unit: 'kWh',
        activityDate: '2024-06-15',
        methodologyId: 'GHG_PROTOCOL_CORPORATE',
        methodologyVersion: '2015',
        qualityTier: 'MEASURED' as const,
        calculationMethod: 'ACTIVITY_FACTOR',
        formulaId: 'ACTIVITY_FACTOR_V1',
        formulaVersion: '1.0.0',
        geography: 'INDIA',
        metadata: { test: true, index: i },
      };
      
      const result = await engine.calculate(request);
      if (result.status === 'SUCCESS') {
        successCount++;
      } else {
        errorCount++;
        console.log(`Error ${i}:`, result.errorCode, result.errorMessage);
      }
    } catch (e) {
      errorCount++;
      console.log(`Exception ${i}:`, e instanceof Error ? e.message : String(e));
    }
  }
  
  const duration = Date.now() - startTime;
  console.log(`Duration: ${duration} ms`);
  console.log(`Success: ${successCount}, Errors: ${errorCount}`);
  console.log(`Rows/second: ${(100 / (duration / 1000)).toFixed(2)}`);
  
  await pool.end();
  process.exit(0);
}

main().catch(async (e) => {
  console.error('Test failed:', e);
  await pool.end();
  process.exit(1);
});