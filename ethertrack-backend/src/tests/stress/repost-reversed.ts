import 'dotenv/config';
import { GHGLedgerService } from '../../../src/services/ghgLedgerService.js';
import { Decimal } from 'decimal.js';
import { safeQuery, pool } from '../../../db/pool.js';

async function main() {
  console.log('=== Re-posting the reversed calculation ===\n');
  
  const calculationId = 'f6a3289c-ec2e-4f86-bcdf-1f2698ff855a';
  
  // Get the calculation details
  const calc = await safeQuery(`
    SELECT * FROM emission_calculations WHERE calculation_id = $1
  `, [calculationId]);
  
  if (calc.rows.length === 0) {
    console.log('Calculation not found');
    await pool.end();
    process.exit(0);
  }
  
  const ec = calc.rows[0];
  console.log('Calculation:', ec.calculation_id, ec.category_code, ec.co2e);
  
  // Get factor details
  const factor = await safeQuery(`
    SELECT * FROM emission_factors WHERE factor_code = $1 AND is_active = true
  `, [ec.factor_code]);
  
  if (factor.rows.length === 0) {
    console.log('Factor not found');
    await pool.end();
    process.exit(0);
  }
  
  const f = factor.rows[0];
  
  // Post to ledger using EXACT values from calculation
  const result = await GHGLedgerService.postCalculation({
    calculationId,
    organizationId: ec.org_id,
    facilityId: null,
    sourceType: 'API',
    sourceJobId: null,
    sourceRowNumber: null,
    reportingPeriodId: null,
    activityDate: ec.date,
    ghgScope: ec.ghg_scope,
    scope3Category: null,
    canonicalActivityType: ec.category_code,
    emissionCategory: ec.category_code,
    geography: f.geography || 'GLOBAL',
    originalQuantity: new Decimal(ec.quantity.toString()),
    originalUnit: ec.unit,
    normalizedQuantity: new Decimal(ec.normalized_quantity.toString()),
    normalizedUnit: ec.normalized_unit,
    unitConversion: ec.unit_conversion,
    factorId: f.factor_id,
    factorVersionId: ec.factor_version_id, // Use exact value from calculation
    factorCode: f.factor_code,
    factorValue: new Decimal(f.factor_value.toString()),
    factorUnitNumerator: f.unit_numerator,
    factorUnitDenominator: f.unit_denominator,
    factorGeography: f.geography,
    factorMethodology: 'GHG_PROTOCOL_CORPORATE',
    factorEffectiveFrom: f.effective_from,
    factorSource: f.source,
    factorGwpBasis: 'GWP100',
    factorUncertaintyPct: ec.uncertainty_pct ? new Decimal(ec.uncertainty_pct.toString()) : null,
    calculationMethod: 'ACTIVITY_FACTOR',
    engineVersion: ec.engine_version || '4.0.0',
    formulaId: ec.formula_id,
    formulaVersion: ec.formula_version,
    co2e: new Decimal(ec.co2e.toString()),
    ghgGas: ec.ghg_gas || 'CO2',
    co2eBasis: ec.co2e_basis || 'GWP100',
    uncertaintyPct: ec.uncertainty_pct ? new Decimal(ec.uncertainty_pct.toString()) : null,
    gasBreakdown: ec.ghg_breakdown,
    allocationMethod: ec.allocation_method,
    allocationFactor: ec.allocation_factor ? new Decimal(ec.allocation_factor.toString()) : null,
    allocationBasis: ec.allocation_basis,
    calculationHash: ec.calculation_hash, // Use EXACT hash from calculation
    inputHash: ec.input_hash, // Use EXACT hash from calculation
    provenanceHash: null,
    calculationDetails: ec.calculation_details || {},
    state: 'POSTED',
    postedBy: 'c83408a5-926c-4c45-b9c8-48e1c35d3c20'
  });
  
  console.log('Result:', result);
  
  // Check reconciliation
  const recon = await safeQuery('SELECT * FROM ghg_ledger_reconciliation');
  console.log('\nReconciliation:', JSON.stringify(recon.rows[0], null, 2));
  
  await pool.end();
  process.exit(0);
}

main().catch(console.error);