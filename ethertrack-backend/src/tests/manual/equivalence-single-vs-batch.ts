import 'dotenv/config';
import { CalculationEngine } from '../../../src/services/calculationEngine/CalculationEngine';
import { BatchCalculationEngine } from '../../../src/services/calculationEngine/BatchCalculationEngine';
import { Decimal } from 'decimal.js';
import { CachedFactorResolutionService } from '../../../src/services/cachedFactorResolutionService';
import { pool } from '../../../db/pool.js';

async function main() {
  console.log('=== 100-Record Single vs Batch Equivalence Test ===\n');
  
  const activities = [
    { type: 'DIESEL_COMBUSTION', scope: 1, unit: 'L', ghgpCategory: 'STATIONARY_COMBUSTION_DIESEL', factorCode: 'IN-DIESEL-HSD-STATIONARY-2024', gwp: 1 },
    { type: 'PETROL_COMBUSTION', scope: 1, unit: 'L', ghgpCategory: 'STATIONARY_COMBUSTION_PETROL', factorCode: 'FUEL_PETROL_IPCC_2006', gwp: 1 },
    { type: 'LPG_COMBUSTION', scope: 1, unit: 'kg', ghgpCategory: 'STATIONARY_COMBUSTION_LPG', factorCode: 'IN-LPG-COMMERCIAL-2024', gwp: 1 },
    { type: 'NATURAL_GAS_COMBUSTION', scope: 1, unit: 'SCM', ghgpCategory: 'STATIONARY_COMBUSTION_NATURAL_GAS', factorCode: 'IN-PNG-STATIONARY-2024', gwp: 1 },
    { type: 'GRID_ELECTRICITY', scope: 2, unit: 'kWh', ghgpCategory: 'PURCHASED_ELECTRICITY', factorCode: 'IN-GRID-AVG-2024', gwp: 1 },
    { type: 'GRID_ELECTRICITY', scope: 2, unit: 'MWh', ghgpCategory: 'GRID_ELECTRICITY_PAT', factorCode: 'ELEC_GRID_IN_CEA_2024', gwp: 1 },
    { type: 'GRID_ELECTRICITY', scope: 2, unit: 'kWh', ghgpCategory: 'PURCHASED_ELECTRICITY', factorCode: 'ELEC_GRID_IN_CEA_2024', gwp: 1 },
    { type: 'PURCHASED_STEAM', scope: 2, unit: 'tonne', ghgpCategory: 'PURCHASED_STEAM', factorCode: 'IN-STEAM-PURCHASED-2024', gwp: 1 },
    { type: 'PURCHASED_STEAM', scope: 2, unit: 'tonne', ghgpCategory: 'PURCHASED_STEAM', factorCode: 'IN-STEAM-PURCHASED-2024', gwp: 1 },
    { type: 'UPSTREAM_TRANSPORT', scope: 3, unit: 'tkm', ghgpCategory: 'UPSTREAM_TRANSPORT', factorCode: 'IN-ROAD-FREIGHT-HGV-2024', gwp: 1 },
    { type: 'BUSINESS_TRAVEL_AIR', scope: 3, unit: 'pkm', ghgpCategory: 'BUSINESS_TRAVEL_AIR', factorCode: 'IN-AIR-DOM-ECONOMY-2024', gwp: 1 },
    { type: 'BUSINESS_TRAVEL_AIR', scope: 3, unit: 'pkm', ghgpCategory: 'BUSINESS_TRAVEL_AIR', factorCode: 'TRAVEL_AIR_IPCC_2006', gwp: 1 },
    { type: 'WASTE_DISPOSAL', scope: 3, unit: 'tonne', ghgpCategory: 'WASTE_DISPOSAL', factorCode: 'IN-HAZ-WASTE-LANDFILL-2024', gwp: 1 },
    { type: 'WASTE_DISPOSAL', scope: 3, unit: 'tonne', ghgpCategory: 'WASTE_DISPOSAL', factorCode: 'IN-HAZ-WASTE-LANDFILL-2024', gwp: 1 },
  ];
  
  const baseRequests: any[] = [];
  
  for (let i = 0; i < 100; i++) {
    const activity = activities[i % activities.length];
    const quantity = new Decimal(Math.floor(Math.random() * 10000) + 100);
    
    const baseRequest = {
      idempotencyKey: `equiv-base-${Date.now()}-${i}-${Math.random().toString(36).substr(2,9)}`,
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
      metadata: { test: true, index: i, activityType: activity.type },
    };
    
    baseRequests.push(baseRequest);
  }
  
  const requests = baseRequests.map(r => ({ ...r, idempotencyKey: `equiv-single-${r.idempotencyKey}` }));
  const batchRequests = baseRequests.map(r => ({ ...r, idempotencyKey: `equiv-batch-${r.idempotencyKey}` }));
  
  console.log('=== 100-Record Single vs Batch Equivalence Test ===\n');
  
  const singleEngine = new CalculationEngine();
  await singleEngine.initialize();
  
  const batchEngine = new BatchCalculationEngine();
  await batchEngine.initialize();
  
  CachedFactorResolutionService.clearCache();
  
  const { safeQuery } = await import('../../db/pool.js');
  await safeQuery(
    `SELECT mv.version_id, mv.version, mv.is_active, mv.effective_from, mv.effective_to
     FROM methodology_versions mv
     JOIN methodology_templates mt ON mv.template_code = mt.template_code
     WHERE mt.template_code = $1 AND mv.version = $2`,
    ['GHG_PROTOCOL_CORPORATE', '2015']
  );
  await safeQuery(
    `SELECT formula_id, formula_version, calculation_method, supported_gases, is_active
     FROM calculation_formulas
     WHERE formula_id = $1 AND formula_version = $2`,
    ['ACTIVITY_FACTOR_V1', '1.0.0']
  );
  
  CachedFactorResolutionService.clearCache();
  
  console.log('\n--- Path A: Single CalculationEngine ---');
  const singleResults: any[] = [];
  const singleStart = Date.now();
  
  for (let i = 0; i < 100; i++) {
    try {
      const result = await singleEngine.calculate(requests[i]);
      if ((i + 1) % 20 === 0) {
        console.log(`  Completed ${i + 1}/100`);
      }
      singleResults.push(result);
    } catch (e) {
      console.error(`  Error at index ${i}:`, e);
      singleResults.push({ status: 'ERROR', error: String(e) });
    }
  }
  
  const singleDuration = Date.now() - singleStart;
  console.log(`Single engine completed in ${singleDuration}ms`);
  
  console.log('\n--- Path B: BatchCalculationEngine ---');
  const batchStart = Date.now();
  const batchResults = await batchEngine.calculateBatch(batchRequests);
  const batchDuration = Date.now() - batchStart;
  console.log(`Batch engine completed in ${batchDuration}ms`);
  
  console.log('\n--- Equivalence Comparison ---');
  let equivalentCount = 0;
  let mismatchCount = 0;
  
  for (let i = 0; i < 100; i++) {
    const singleResult = singleResults[i];
    const batchResult = batchResults[i];
    const mismatches: string[] = [];
    
    if (!singleResult || !batchResult) {
      console.log(`Record ${i}: Missing result`);
      mismatchCount++;
      continue;
    }
    
    if (singleResult.status !== batchResult.status) {
      console.log(`Record ${i}: Status mismatch - single=${singleResult.status}, batch=${batchResult.status}`);
      mismatchCount++;
      continue;
    }
    
    if (singleResult.status === 'SUCCESS') {
      if (!singleResult.calculatedValue?.equals(batchResult.calculatedValue)) {
        console.log(`Record ${i}: CO2e mismatch: single=${singleResult.calculatedValue}, batch=${batchResult.calculatedValue}`);
        mismatches.push('CO2e');
      }
      if (!singleResult.normalizedQuantity?.equals(batchResult.normalizedQuantity)) {
        mismatches.push('normalizedQuantity');
      }
      if (singleResult.normalizedUnit !== batchResult.normalizedUnit) {
        mismatches.push('normalizedUnit');
      }
      if (singleResult.ghgGas !== batchResult.ghgGas) {
        mismatches.push('ghgGas');
      }
      if (singleResult.co2eBasis !== batchResult.co2eBasis) {
        mismatches.push('co2eBasis');
      }
      if (!singleResult.uncertaintyPct?.equals(batchResult.uncertaintyPct)) {
        mismatches.push('uncertaintyPct');
      }
      if (singleResult.calculationHash !== batchResult.calculationHash) {
        mismatches.push('calculationHash');
      }
      if (singleResult.inputHash !== batchResult.inputHash) {
        mismatches.push('inputHash');
      }
      if (singleResult.provenance?.factor?.factorVersionId !== batchResult.provenance?.factor?.factorVersionId) {
        mismatches.push('factorVersionId');
      }
      if (singleResult.provenance?.factor?.factorValue?.toString() !== batchResult.provenance?.factor?.factorValue?.toString()) {
        mismatches.push('factorValue');
      }
      if (singleResult.provenance?.factor?.factorCode !== batchResult.provenance?.factor?.factorCode) {
        mismatches.push('factorCode');
      }
      if (singleResult.provenance?.methodology?.methodologyVersion !== batchResult.provenance?.methodology?.methodologyVersion) {
        mismatches.push('methodologyVersion');
      }
      if (singleResult.provenance?.methodology?.formulaVersion !== batchResult.provenance?.methodology?.formulaVersion) {
        mismatches.push('formulaVersion');
      }
      
      const singleGas = JSON.stringify(singleResult.gasBreakdown || []);
      const batchGas = JSON.stringify(batchResult.gasBreakdown || []);
      if (singleGas !== batchGas) {
        mismatches.push('gasBreakdown');
      }
      
      const singleAlloc = JSON.stringify(singleResult.allocation || {});
      const batchAlloc = JSON.stringify(batchResult.allocation || {});
      if (singleAlloc !== batchAlloc) {
        mismatches.push('allocation');
      }
      
      if (mismatches.length === 0) {
        equivalentCount++;
      } else {
        mismatchCount++;
      }
    } else {
      if (singleResult.error !== batchResult.error) {
        console.log(`Record ${i}: Both failed but different errors`);
        mismatchCount++;
      } else {
        equivalentCount++;
      }
    }
  }
  
  console.log(`\n=== EQUIVALENCE RESULTS ===`);
  console.log(`Records tested: 100`);
  console.log(`Equivalent: ${equivalentCount}`);
  console.log(`Mismatches: ${mismatchCount}`);
  console.log(`Success Rate: ${(equivalentCount / 100 * 100).toFixed(1)}%`);
  
  console.log('\n=== LEDGER VERIFICATION ===');
  let ledgerMatches = 0;
  let ledgerMismatches = 0;
  
  for (let i = 0; i < 100; i++) {
    const singleResult = singleResults[i];
    const batchResult = batchResults[i];
    
    if (singleResult.status === 'SUCCESS' && batchResult.status === 'SUCCESS') {
      const singleCalcId = singleResult.calculationId;
      const batchCalcId = batchResult.calculationId;
      
      if (singleCalcId && batchCalcId) {
        const singleLedger = await safeQuery(
          `SELECT co2e, factor_version_id, calculation_hash, state FROM ghg_ledger WHERE calculation_id = $1`,
          [singleCalcId]
        );
        const batchLedger = await safeQuery(
          `SELECT co2e, factor_version_id, calculation_hash, state FROM ghg_ledger WHERE calculation_id = $1`,
          [batchCalcId]
        );
        
        if (singleLedger.rows.length > 0 && batchLedger.rows.length > 0) {
          const sl = singleLedger.rows[0];
          const bl = batchLedger.rows[0];
          
          if (sl.co2e === bl.co2e && sl.factor_version_id === bl.factor_version_id && sl.calculation_hash === bl.calculation_hash && sl.state === bl.state) {
            ledgerMatches++;
          } else {
            ledgerMismatches++;
            console.log(`Ledger mismatch for calc ${singleCalcId}:`, { single: sl, batch: bl });
          }
        }
      }
    }
  }
  
  console.log(`Ledger matches: ${ledgerMatches}, mismatches: ${ledgerMismatches}`);
  
  console.log('\n=== FINAL SUMMARY ===');
  console.log(`Records tested: 100`);
  console.log(`Calculation equivalence: ${equivalentCount}/100 (${(equivalentCount/100*100).toFixed(1)}%)`);
  console.log(`Ledger equivalence: ${ledgerMatches}/${ledgerMatches+ledgerMismatches} (${ledgerMatches+ledgerMismatches>0 ? (ledgerMatches/(ledgerMatches+ledgerMismatches)*100).toFixed(1) : 0}%)`);
  console.log(`Single engine duration: ${singleDuration}ms (${(100/(singleDuration/1000)).toFixed(2)} rows/sec)`);
  console.log(`Batch engine duration: ${batchDuration}ms (${(100/(batchDuration/1000)).toFixed(2)} rows/sec)`);
  
  if (equivalentCount === 100 && ledgerMismatches === 0) {
    console.log('\n✅ ALL TESTS PASSED - 100% EQUIVALENCE ACHIEVED');
    process.exit(0);
  } else {
    console.log('\n❌ SOME TESTS FAILED');
    process.exit(1);
  }
}

main().catch(async (e) => {
  console.error('Test failed:', e);
  await pool.end();
  process.exit(1);
});