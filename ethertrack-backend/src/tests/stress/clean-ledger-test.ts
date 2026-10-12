import 'dotenv/config';
import { GHGLedgerService } from '../../../src/services/ghgLedgerService.js';
import { Decimal } from 'decimal.js';
import { safeQuery, pool } from '../../../db/pool.js';

async function main() {
  console.log('=== Testing clean ledger posting flow ===\n');
  
  // Get an existing SUCCESS calculation
  const calc = await safeQuery('SELECT calculation_id FROM emission_calculations WHERE status = \'SUCCESS\' AND calculation_id NOT IN (SELECT calculation_id FROM ghg_ledger WHERE state = \'POSTED\') LIMIT 1');
  
  if (calc.rows.length === 0) {
    console.log('No unposted SUCCESS calculations found');
    await pool.end();
    process.exit(0);
  }
  
  const calculationId = calc.rows[0].calculation_id;
  console.log('Using calculation:', calculationId);
  
  // Now post to ledger
  const result = await GHGLedgerService.postCalculation({
    calculationId,
    organizationId: '00000000-0000-0000-0000-000000000001',
    facilityId: null,
    sourceType: 'API',
    sourceJobId: null,
    sourceRowNumber: null,
    reportingPeriodId: null,
    activityDate: '2024-06-15',
    ghgScope: 2,
    scope3Category: null,
    canonicalActivityType: 'PURCHASED_ELECTRICITY',
    emissionCategory: 'Purchased Electricity',
    geography: 'INDIA',
    originalQuantity: new Decimal('1000'),
    originalUnit: 'kWh',
    normalizedQuantity: new Decimal('1000'),
    normalizedUnit: 'kWh',
    unitConversion: null,
    factorId: '52f1a6c6-9072-46d8-960a-f2d7d298f92c',
    factorVersionId: 'f4605f01-1d66-4f3b-be55-6a9c5ae7a623',
    factorCode: 'ELEC_GRID_IN_CEA_2024',
    factorValue: new Decimal('0.000727'),
    factorUnitNumerator: 'tCO2',
    factorUnitDenominator: 'kWh',
    factorGeography: 'INDIA',
    factorMethodology: 'GHG_PROTOCOL_CORPORATE',
    factorEffectiveFrom: '2024-03-31',
    factorSource: 'CEA_V20_0',
    factorGwpBasis: 'GWP100',
    factorUncertaintyPct: new Decimal('5'),
    calculationMethod: 'ACTIVITY_FACTOR',
    engineVersion: '4.0.0',
    formulaId: 'ACTIVITY_FACTOR_V1',
    formulaVersion: '1.0.0',
    co2e: new Decimal('0.727'),
    ghgGas: 'CO2',
    co2eBasis: 'GWP100',
    uncertaintyPct: new Decimal('5'),
    gasBreakdown: null,
    allocationMethod: null,
    allocationFactor: null,
    allocationBasis: null,
    calculationHash: 'test-hash-' + Date.now(),
    inputHash: 'test-input-hash-' + Date.now(),
    provenanceHash: null,
    calculationDetails: {},
    state: 'POSTED',
    postedBy: 'c83408a5-926c-4c45-b9c8-48e1c35d3c20'
  });
  
  console.log('Ledger post result:', result);
  
  // Check reconciliation
  const recon = await safeQuery('SELECT * FROM ghg_ledger_reconciliation');
  console.log('\nReconciliation:', JSON.stringify(recon.rows[0], null, 2));
  
  // Check if this calculation has a matching ledger entry
  const match = await safeQuery(`
    SELECT gl.ledger_id, gl.calculation_id, ec.status
    FROM ghg_ledger gl
    JOIN emission_calculations ec ON ec.calculation_id = gl.calculation_id
    WHERE gl.calculation_id = $1
  `, [calculationId]);
  console.log('\nMatching ledger entry:', JSON.stringify(match.rows[0], null, 2));
  
  await pool.end();
  process.exit(0);
}

main().catch(console.error);