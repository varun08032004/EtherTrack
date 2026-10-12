import 'dotenv/config';
import { GHGLedgerService } from '../../../src/services/ghgLedgerService';
import { Decimal } from 'decimal.js';
import { pool } from '../../../db/pool.js';
import { randomUUID } from 'crypto';

async function main() {
  console.log('=== Testing Exactly-Once Ledger Constraint ===\n');
  
  // First, create a valid calculation in the database
  const testCalcId = randomUUID();
  const orgId = '00000000-0000-0000-0000-000000000001';
  
  console.log(`Creating test calculation: ${testCalcId}\n`);
  
  // Use minimal required columns - explicitly name them
  await pool.query(`
    INSERT INTO emission_calculations (
      calculation_id, org_id, category_code, methodology_template,
      quantity, unit, date, factor_code, factor_value, unit_numerator, unit_denominator,
      co2e, ghg_scope, calculation_details, metadata, factor_version_id, methodology_version_id,
      engine_version, unit_conversion_applied, normalized_quantity, normalized_unit,
      uncertainty_pct, ghg_breakdown, allocation_method, allocation_factor, allocation_basis,
      verification_status, formula_id, formula_version, calculation_hash, input_hash,
      ghg_gas, co2e_basis, idempotency_key, status, requested_at, started_at, completed_at, unit_conversion,
      user_id, created_at, updated_at, activity_id, error_code, error_message, verified_by, verified_at
    ) VALUES (
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18,
      $19, $20, $21, $22, $23, $24, $25, $26, $27, $28, $29, $30, $31, $32, $33, $34, $35, $36,
      $37, $38, $39, $40, $41, $42, $43, $44, $45, $46, $47
    )
  `, [
    testCalcId, orgId, 'GRID_ELECTRICITY', 'GHG_PROTOCOL_CORPORATE',
    100, 'kWh', '2024-06-15', 'IN-GRID-AVG-2024', '0.000727', 'tCO2e', 'kWh',
    '0.0727', 2, '{}', '{}', '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000003',
    '4.0.0', false, 100, 'kWh', 5, '[]', null, null, null,
    'SUCCESS', 'ACTIVITY_FACTOR_V1', '1.0.0', 'test_hash', 'test_input_hash',
    'CO2e', 'GWP100', `test-idempotency-key-${testCalcId}`, 'SUCCESS', new Date().toISOString(), new Date().toISOString(), new Date().toISOString(), null,
    'c83408a5-926c-4c45-b9c8-48e1c35d3c20', new Date().toISOString(), new Date().toISOString(), null, null, null, null, null
  ]);
  
  console.log(`Testing with calculation: ${testCalcId}\n`);
  
  // Build a valid LedgerPostingInput
  const input = {
    calculationId: testCalcId,
    organizationId: orgId,
    facilityId: '00000000-0000-0000-0000-000000000003',
    sourceType: 'MANUAL' as const,
    sourceJobId: null,
    sourceRowNumber: null,
    reportingPeriodId: null,
    activityDate: '2024-06-15',
    ghgScope: 2 as const,
    scope3Category: null,
    canonicalActivityType: 'GRID_ELECTRICITY',
    emissionCategory: 'SCOPE_2_ELECTRICITY',
    geography: 'INDIA',
    originalQuantity: new Decimal(100),
    originalUnit: 'kWh',
    normalizedQuantity: new Decimal(100),
    normalizedUnit: 'kWh',
    unitConversion: null,
    factorId: '00000000-0000-0000-0000-000000000001',
    factorVersionId: '00000000-0000-0000-0000-000000000002',
    factorCode: 'IN-GRID-AVG-2024',
    factorValue: new Decimal('0.000727'),
    factorUnitNumerator: 'tCO2e',
    factorUnitDenominator: 'kWh',
    factorGeography: 'INDIA',
    factorMethodology: 'GHG_PROTOCOL_CORPORATE',
    factorEffectiveFrom: '2024-01-01',
    factorSource: 'CEA',
    factorGwpBasis: 'IPCC_AR6',
    factorUncertaintyPct: new Decimal(5),
    calculationMethod: 'ACTIVITY_FACTOR',
    engineVersion: '4.0.0',
    formulaId: 'ACTIVITY_FACTOR_V1',
    formulaVersion: '1.0.0',
    co2e: new Decimal('0.0727'),
    ghgGas: 'CO2e',
    co2eBasis: 'GWP100',
    uncertaintyPct: new Decimal(5),
    gasBreakdown: null,
    allocationMethod: null,
    allocationFactor: null,
    allocationBasis: null,
    calculationHash: 'test_hash',
    inputHash: 'test_input_hash',
    provenanceHash: null,
    calculationDetails: null,
    state: 'POSTED',
    postedAt: new Date().toISOString(),
    postedBy: null
  };
  
  console.log(`Testing with calculation: ${testCalcId}\n`);
  
  // Test 1: Sequential duplicate posting (1x, 2x, 10x)
  console.log('--- Test 1: Sequential duplicate posting (1x, 2x, 10x) ---');
  for (let i = 1; i <= 10; i++) {
    try {
      await GHGLedgerService.postCalculation(input);
      if (i === 1) {
        console.log(`Attempt ${i}: SUCCESS (first posting)`);
      } else {
        console.log(`Attempt ${i}: UNEXPECTED SUCCESS`);
      }
    } catch (e: any) {
      if (e.code === '23505' && e.constraint === 'unq_ghg_ledger_calculation_posted') {
        console.log(`Attempt ${i} failed (expected): ${e.message.split('\n')[0]}`);
      } else {
        console.log(`Attempt ${i} failed (unexpected): ${e.message}`);
      }
    }
  }
  
  const check1 = await pool.query(
    `SELECT COUNT(*) FROM ghg_ledger WHERE calculation_id = $1`,
    [testCalcId]
  );
  console.log(`\nLedger entries for this calculation: ${check1.rows[0].count} (type: ${typeof check1.rows[0].count})`);
  
  // Test 2: Concurrent duplicate posting
  console.log('\n--- Test 2: Concurrent duplicate posting ---');
  const concurrentPromises = Array(10).fill(null).map(() => 
    GHGLedgerService.postCalculation(input).catch(e => e)
  );
  
  const concurrentResults = await Promise.all(concurrentPromises);
  const succeeded = concurrentResults.filter(r => !(r instanceof Error)).length;
  const failed = concurrentResults.filter(r => r instanceof Error).length;
  
  console.log(`Concurrent: ${succeeded} succeeded, ${failed} failed`);
  if (failed > 0) {
    const firstError = concurrentResults.find(r => r instanceof Error) as Error;
    console.log(`Error sample: ${firstError.message.split('\n')[0]}`);
  }
  
  const check2 = await pool.query(
    `SELECT COUNT(*) FROM ghg_ledger WHERE calculation_id = $1`,
    [testCalcId]
  );
  console.log(`Ledger entries for this calculation: ${check2.rows[0].count} (type: ${typeof check2.rows[0].count})`);
  
  // Clean up (both ghg_ledger and emission_calculations cannot be deleted due to triggers)
  
  await pool.end();
  
if (parseInt(check1.rows[0].count) === 1 && parseInt(check2.rows[0].count) === 1) {
    console.log('\n✅ EXACTLY-ONCE CONSTRAINT VERIFIED');
    process.exit(0);
  } else {
    console.log('\n❌ EXACTLY-ONCE CONSTRAINT VIOLATED');
    process.exit(1);
  }
}

main().catch(async (e) => { 
  console.error(e); 
  try { await pool.end(); } catch {}
  process.exit(1); 
});