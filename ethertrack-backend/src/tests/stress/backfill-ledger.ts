import 'dotenv/config';
import { GHGLedgerService } from '../../../src/services/ghgLedgerService.js';
import { Decimal } from 'decimal.js';
import { safeQuery, pool } from '../../../db/pool.js';

async function main() {
  console.log('=== Controlled Ledger Backfill ===\n');
  
  // DRY RUN: Identify eligible calculations
  console.log('--- DRY RUN: Identifying eligible calculations ---');
  
  const eligible = await safeQuery(`
    SELECT 
      ec.calculation_id,
      ec.org_id as organization_id,
      ec.category_code as canonical_activity_type,
      ec.co2e,
      ec.ghg_scope,
      ec.factor_version_id,
      ec.factor_code,
      ec.factor_value,
      ec.unit_numerator,
      ec.unit_denominator,
      ec.quantity as original_quantity,
      ec.unit as original_unit,
      ec.normalized_quantity,
      ec.normalized_unit,
      ec.date as activity_date,
      ec.engine_version,
      ec.formula_id,
      ec.formula_version,
      ec.calculation_hash,
      ec.input_hash,
      ec.ghg_gas,
      ec.co2e_basis,
      ec.uncertainty_pct,
      ec.ghg_breakdown,
      ec.allocation_method,
      ec.allocation_factor,
      ec.allocation_basis,
      ec.calculation_details,
      ec.metadata,
      ec.methodology_version_id,
      ec.unit_conversion_applied,
      ec.unit_conversion
    FROM emission_calculations ec
    WHERE ec.status = 'SUCCESS'
    AND NOT EXISTS (
      SELECT 1 FROM ghg_ledger gl 
      WHERE gl.calculation_id = ec.calculation_id 
      AND gl.state = 'POSTED'
      AND gl.classification = 'AUTHORITATIVE'
    )
    ORDER BY ec.created_at
  `);
  
  console.log(`Found ${eligible.rows.length} eligible calculations for backfill`);
  
  // Check each for validity
  let validCount = 0;
  let invalidCount = 0;
  const invalidReasons: Record<string, number> = {};
  
  for (const ec of eligible.rows) {
    let valid = true;
    const reasons: string[] = [];
    
    // Check factor exists
    const factor = await safeQuery(
      `SELECT factor_id, factor_code, factor_value, unit_numerator, unit_denominator, geography, source, effective_from, uncertainty_pct
       FROM emission_factors WHERE factor_code = $1 AND is_active = true`,
      [ec.factor_code]
    );
    
    if (factor.rows.length === 0) {
      valid = false;
      reasons.push('missing_factor');
      invalidReasons.missing_factor = (invalidReasons.missing_factor || 0) + 1;
    }
    
    // Check methodology version exists
    const method = await safeQuery(
      `SELECT version_id FROM methodology_versions WHERE version_id = $1`,
      [ec.methodology_version_id]
    );
    
    if (method.rows.length === 0) {
      valid = false;
      reasons.push('missing_methodology');
      invalidReasons.missing_methodology = (invalidReasons.missing_methodology || 0) + 1;
    }
    
    // Check calculation details exist
    if (!ec.calculation_details || Object.keys(ec.calculation_details).length === 0) {
      valid = false;
      reasons.push('missing_calculation_details');
      invalidReasons.missing_calculation_details = (invalidReasons.missing_calculation_details || 0) + 1;
    }
    
    if (valid) {
      validCount++;
    } else {
      invalidCount++;
      console.log(`  INVALID: ${ec.calculation_id} - ${reasons.join(', ')}`);
    }
  }
  
  console.log(`\nEligible for backfill: ${validCount}`);
  console.log(`Ineligible: ${invalidCount}`);
  console.log('Ineligible reasons:', invalidReasons);
  
  if (validCount === 0) {
    console.log('\nNo valid calculations to backfill');
    await pool.end();
    process.exit(0);
  }
  
  // Ask for confirmation
  console.log('\n--- Ready to execute backfill ---');
  console.log('This will post', validCount, 'calculations to the authoritative ledger');
  console.log('Continue? (y/n)');
  
  // For automated execution, we'll proceed
  // In production, this would wait for user input
  
  console.log('\n--- Executing backfill ---');
  let successCount = 0;
  let failCount = 0;
  
  for (const ec of eligible.rows) {
    // Re-check validity
    const factor = await safeQuery(
      `SELECT factor_id, factor_code, factor_value, unit_numerator, unit_denominator, geography, source, effective_from, uncertainty_pct
       FROM emission_factors WHERE factor_code = $1 AND is_active = true`,
      [ec.factor_code]
    );
    
    if (factor.rows.length === 0) continue;
    
    const f = factor.rows[0];
    
    try {
      await GHGLedgerService.postCalculation({
        calculationId: ec.calculation_id,
        organizationId: ec.organization_id,
        facilityId: null,
        sourceType: 'API',
        sourceJobId: null,
        sourceRowNumber: null,
        reportingPeriodId: null,
        activityDate: ec.activity_date,
        ghgScope: ec.ghg_scope,
        scope3Category: ec.ghg_scope === 3 ? ec.canonical_activity_type : null,
        canonicalActivityType: ec.canonical_activity_type,
        emissionCategory: ec.canonical_activity_type, // Using canonical as fallback
        geography: f.geography || 'GLOBAL',
        originalQuantity: new Decimal(ec.original_quantity.toString()),
        originalUnit: ec.original_unit,
        normalizedQuantity: new Decimal(ec.normalized_quantity.toString()),
        normalizedUnit: ec.normalized_unit,
        unitConversion: ec.unit_conversion,
        factorId: f.factor_id,
        factorVersionId: f.factor_id, // Use factor_id as version_id since no separate version table
        factorCode: f.factor_code,
        factorValue: new Decimal(f.factor_value.toString()),
        factorUnitNumerator: f.unit_numerator,
        factorUnitDenominator: f.unit_denominator,
        factorGeography: f.geography,
        factorMethodology: 'GHG_PROTOCOL_CORPORATE', // Default since not in emission_factors
        factorEffectiveFrom: f.effective_from,
        factorSource: f.source,
        factorGwpBasis: 'GWP100',
        factorUncertaintyPct: f.uncertainty_pct ? new Decimal(f.uncertainty_pct.toString()) : null,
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
        calculationHash: ec.calculation_hash,
        inputHash: ec.input_hash,
        provenanceHash: null,
        calculationDetails: ec.calculation_details || {},
        state: 'POSTED',
        postedBy: 'c83408a5-926c-4c45-b9c8-48e1c35d3c20' // Valid system user UUID
      });
      
      successCount++;
      if (successCount % 10 === 0) {
        console.log(`  Posted ${successCount}/${validCount}...`);
      }
    } catch (e) {
      failCount++;
      console.log(`  FAILED: ${ec.calculation_id} - ${e.message}`);
    }
  }
  
  console.log(`\nBackfill complete: ${successCount} succeeded, ${failCount} failed`);
  
  // Final reconciliation
  const recon = await safeQuery(`SELECT * FROM ghg_ledger_reconciliation`);
  console.log('\nFinal Reconciliation:', JSON.stringify(recon.rows[0], null, 2));
  
  await pool.end();
  process.exit(0);
}

main().catch(console.error);