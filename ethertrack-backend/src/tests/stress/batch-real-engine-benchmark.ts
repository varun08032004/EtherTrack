import 'dotenv/config';
import { BatchCalculationEngine } from '../../../src/services/calculationEngine/BatchCalculationEngine';
import { Decimal } from 'decimal.js';
import { CachedFactorResolutionService } from '../../../src/services/cachedFactorResolutionService';

async function main() {
  console.log('=== INSTRUMENTED BATCH BENCHMARK (Using Real Engine) ===');
  console.log('Testing 1000 rows...\n');
  
  const batchEngine = new BatchCalculationEngine();
  await batchEngine.initialize();
  
  const activities = [
    { type: 'GRID_ELECTRICITY', scope: 2, unit: 'kWh', ghgpCategory: 'PURCHASED_ELECTRICITY', factorCode: 'IN-GRID-AVG-2024' },
    { type: 'DIESEL_COMBUSTION', scope: 1, unit: 'L', ghgpCategory: 'STATIONARY_COMBUSTION_DIESEL', factorCode: 'IN-DIESEL-HSD-STATIONARY-2024' },
    { type: 'NATURAL_GAS_COMBUSTION', scope: 1, unit: 'SCM', ghgpCategory: 'STATIONARY_COMBUSTION_NATURAL_GAS', factorCode: 'IN-PNG-STATIONARY-2024' },
    { type: 'UPSTREAM_TRANSPORT', scope: 3, unit: 'tkm', ghgpCategory: 'UPSTREAM_TRANSPORT', factorCode: 'IN-ROAD-FREIGHT-HGV-2024' },
    { type: 'BUSINESS_TRAVEL_AIR', scope: 3, unit: 'pkm', ghgpCategory: 'BUSINESS_TRAVEL_AIR', factorCode: 'IN-AIR-DOM-ECONOMY-2024' },
  ];
  
  const runBenchmark = async (runNumber: number) => {
    const requests = [];
    for (let i = 0; i < 1000; i++) {
      const activity = activities[i % activities.length];
      const quantity = new Decimal(Math.floor(Math.random() * 10000) + 100);
      requests.push({
        idempotencyKey: `bench-${runNumber}-${i}-${Date.now()}`,
        organizationId: '00000000-0000-0000-0000-000000000001',
        facilityId: '00000000-0000-0000-0000-000000000003',
        activityType: activity.type,
        ghgpScope: activity.scope,
        ghgpCategory: activity.ghgpCategory,
        quantity,
        unit: activity.unit,
        activityDate: '2024-06-15',
        methodologyId: 'GHG_PROTOCOL_CORPORATE',
        methodologyVersion: '2015',
        qualityTier: 'MEASURED' as const,
        calculationMethod: 'ACTIVITY_FACTOR',
        formulaId: 'ACTIVITY_FACTOR_V1',
        formulaVersion: '1.0.0',
        geography: 'INDIA',
        metadata: { test: true, run: runNumber, index: i },
      });
    }
    
    CachedFactorResolutionService.clearCache();
    const start = Date.now();
    const results = await batchEngine.calculateBatch(requests);
    const duration = Date.now() - start;
    
    const successCount = results.filter(r => r.status === 'SUCCESS').length;
    const rowsPerSec = (1000 / (duration / 1000)).toFixed(2);
    
    console.log(`--- Run ${runNumber} ---`);
    console.log(`Total: ${duration} ms`);
    console.log(`Rows/sec: ${rowsPerSec}`);
    console.log(`Success: ${successCount}/1000`);
    
    return { duration, rowsPerSec: parseFloat(rowsPerSec), successCount };
  };
  
  const runs = 3;
  const results = [];
  
  for (let i = 1; i <= runs; i++) {
    results.push(await runBenchmark(i));
  }
  
  console.log('\n=== AVERAGES (3 runs) ===');
  const avgDuration = results.reduce((sum, r) => sum + r.duration, 0) / runs;
  const avgRowsPerSec = results.reduce((sum, r) => sum + r.rowsPerSec, 0) / runs;
  console.log(`Avg Total: ${Math.round(avgDuration)} ms`);
  console.log(`Avg Rows/sec: ${avgRowsPerSec.toFixed(2)}`);
  
  // Check if performance meets target
  if (avgRowsPerSec >= 100) {
    console.log('\n✅ PERFORMANCE TARGET MET (≥100 rows/sec)');
    process.exit(0);
  } else {
    console.log('\n❌ PERFORMANCE TARGET NOT MET (<100 rows/sec)');
    process.exit(1);
  }
}

main().catch(e => { console.error(e); process.exit(1); });