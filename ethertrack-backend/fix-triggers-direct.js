const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL, 
  ssl: { rejectUnauthorized: false } 
});

async function fixTriggers() {
  console.log('Fixing trigger functions directly in database...');
  
  try {
    // Fix 1: prevent_calculation_mutation (emission_calculations)
    console.log('\n1. Fixing prevent_calculation_mutation...');
    await pool.query(`
      CREATE OR REPLACE FUNCTION prevent_calculation_mutation()
      RETURNS TRIGGER AS $$
      DECLARE
          immutable_fields TEXT[] := ARRAY[
              'quantity', 'unit', 'date', 'factor_code', 'factor_value',
              'unit_numerator', 'unit_denominator', 'co2e', 'ghg_scope',
              'factor_version_id', 'methodology_version_id', 'engine_version',
              'unit_conversion_applied', 'normalized_quantity', 'normalized_unit',
              'uncertainty_pct', 'ghg_breakdown', 'allocation_method', 'allocation_factor',
              'allocation_basis', 'formula_id', 'formula_version',
              'calculation_hash', 'input_hash', 'activity_id',
              'ghg_gas', 'co2e_basis', 'category_code', 'methodology_template'
          ];
          field TEXT;
      BEGIN
          IF TG_OP = 'UPDATE' THEN
              IF OLD.status = 'SUCCESS' THEN
                  FOREACH field IN ARRAY immutable_fields LOOP
                      EXECUTE format('SELECT ($1.%I IS DISTINCT FROM $2.%I)', field, field)
                      USING OLD, NEW
                      INTO STRICT field;
                      
                      IF field IS NOT NULL THEN
                          RAISE EXCEPTION 'Immutable field % cannot be modified on SUCCESS calculation %', field, OLD.calculation_id
                              USING ERRCODE = 'P0001';
                      END IF;
                  END LOOP;
                  
                  IF OLD.status = 'SUCCESS' AND NEW.status IS DISTINCT FROM OLD.status THEN
                      RAISE EXCEPTION 'Calculation with status SUCCESS is immutable and cannot change status'
                          USING ERRCODE = 'P0001';
                  END IF;
              END IF;
              
              RETURN NEW;
          END IF;
          
          IF TG_OP = 'DELETE' AND OLD.status = 'SUCCESS' THEN
              RAISE EXCEPTION 'SUCCESS calculations cannot be deleted'
                  USING ERRCODE = 'P0001';
          END IF;
          
          IF TG_OP = 'DELETE' THEN
              RETURN OLD;
          END IF;
          
          RETURN NEW;
      END;
      $$ LANGUAGE plpgsql SECURITY DEFINER;
    `);
    console.log('  ✓ Fixed prevent_calculation_mutation');

    // Fix 2: prevent_ghg_ledger_mutation
    console.log('\n2. Fixing prevent_ghg_ledger_mutation...');
    await pool.query(`
      CREATE OR REPLACE FUNCTION prevent_ghg_ledger_mutation()
      RETURNS TRIGGER AS $$
      DECLARE
          immutable_fields TEXT[] := ARRAY[
              'calculation_id', 'organization_id', 'facility_id',
              'source_type', 'source_job_id', 'source_row_number',
              'reporting_period_id', 'activity_date', 'ghg_scope',
              'scope_3_category', 'canonical_activity_type', 'emission_category',
              'geography', 'original_quantity', 'original_unit',
              'normalized_quantity', 'normalized_unit', 'unit_conversion',
              'factor_id', 'factor_version_id', 'factor_code', 'factor_value',
              'factor_unit_numerator', 'factor_unit_denominator', 'factor_geography',
              'factor_methodology', 'factor_effective_from', 'factor_source',
              'factor_gwp_basis', 'factor_uncertainty_pct',
              'calculation_method', 'engine_version', 'formula_id', 'formula_version',
              'co2e', 'ghg_gas', 'co2e_basis', 'uncertainty_pct',
              'gas_breakdown', 'allocation_method', 'allocation_factor', 'allocation_basis',
              'calculation_hash', 'input_hash', 'provenance_hash',
'calculation_details'
        ];
        field TEXT;
        field_changed BOOLEAN;
    BEGIN
        IF TG_OP = 'UPDATE' THEN
            IF OLD.state = 'POSTED' THEN
FOREACH field IN ARRAY immutable_fields LOOP
                       EXECUTE format('SELECT ($1.%I IS DISTINCT FROM $2.%I)', field, field)
                       USING OLD, NEW
                       INTO STRICT field_changed;
                       
                       IF field_changed THEN
                           RAISE EXCEPTION 'Immutable field % cannot be modified on SUCCESS calculation %', field, OLD.calculation_id
                               USING ERRCODE = 'P0001';
                       END IF;
                   END LOOP;
                  
                  IF OLD.state = 'POSTED' AND NEW.state = 'POSTED' THEN
                  -- Allow if only updated_at changed (handled by trigger below)
                  NULL;
              ELSIF OLD.state = 'POSTED' AND NEW.state IN ('REVERSED', 'SUPERSEDED') THEN
                      IF NEW.reversal_reason IS NULL AND NEW.supersession_reason IS NULL THEN
                          RAISE EXCEPTION 'State transition from POSTED to % requires reversal_reason or supersession_reason', NEW.state
                              USING ERRCODE = 'P0001';
                      END IF;
                  ELSIF OLD.state IN ('REVERSED', 'SUPERSEDED') THEN
                      RAISE EXCEPTION 'Ledger entry in state % is terminal and cannot be modified', OLD.state
                          USING ERRCODE = 'P0001';
                  END IF;
              END IF;
              
              IF TG_OP = 'DELETE' THEN
                  RAISE EXCEPTION 'GHG Ledger entries cannot be deleted'
                      USING ERRCODE = 'P0001';
              END IF;
          END IF;
          
          RETURN NEW;
      END;
      $$ LANGUAGE plpgsql SECURITY DEFINER;
    `);
    console.log('  ✓ Fixed prevent_ghg_ledger_mutation');

    // Fix 3: prevent_emission_calculations_mutation
    console.log('\n3. Fixing prevent_emission_calculations_mutation...');
    await pool.query(`
      CREATE OR REPLACE FUNCTION prevent_emission_calculations_mutation()
      RETURNS TRIGGER AS $$
      DECLARE
          immutable_fields TEXT[] := ARRAY[
              'calculation_id', 'idempotency_key', 'org_id', 'user_id', 'category_code',
              'methodology_template', 'quantity', 'unit', 'date', 'factor_code',
              'factor_value', 'unit_numerator', 'unit_denominator', 'co2e',
              'ghg_scope', 'calculation_details', 'metadata', 'factor_version_id',
              'methodology_version_id', 'engine_version', 'unit_conversion_applied',
              'normalized_quantity', 'normalized_unit', 'uncertainty_pct',
              'ghg_breakdown', 'allocation_method', 'allocation_factor', 'allocation_basis',
              'verification_status', 'formula_id', 'formula_version', 'calculation_hash',
              'input_hash', 'activity_id', 'ghg_gas', 'co2e_basis', 'status'
          ];
          field TEXT;
          field_changed BOOLEAN;
      BEGIN
          IF TG_OP = 'UPDATE' THEN
              IF OLD.state = 'SUCCESS' THEN
                  FOREACH field IN ARRAY immutable_fields LOOP
                      EXECUTE format('SELECT ($1.%I IS DISTINCT FROM $2.%I)', field, field)
                      USING OLD, NEW
                      INTO STRICT field_changed;
                      
                      IF field_changed THEN
                          RAISE EXCEPTION 'Immutable field % cannot be modified on SUCCESS calculation %', field, OLD.calculation_id
                              USING ERRCODE = 'P0001';
                      END IF;
                  END LOOP;
                  
                  IF OLD.state = 'SUCCESS' AND NEW.state = 'SUCCESS' THEN
                  ELSIF OLD.state = 'SUCCESS' AND NEW.state IN ('FAILED', 'REVERSED', 'SUPERSEDED') THEN
                  ELSIF OLD.state IN ('FAILED', 'REVERSED', 'SUPERSEDED') THEN
                      RAISE EXCEPTION 'Calculation in state % is terminal and cannot be modified', OLD.state
                          USING ERRCODE = 'P0001';
                  END IF;
              END IF;
              
              IF TG_OP = 'DELETE' THEN
                  RAISE EXCEPTION 'Emission calculations cannot be deleted'
                      USING ERRCODE = 'P0001';
              END IF;
          END IF;
          
          RETURN NEW;
      END;
      $$ LANGUAGE plpgsql SECURITY DEFINER;
    `);
    console.log('  ✓ Fixed prevent_emission_calculations_mutation');

    // Verify the fixes by checking the function definitions
    console.log('\n4. Verifying fixes...');
    const check1 = await pool.query(`
      SELECT prosrc FROM pg_proc WHERE proname = 'prevent_calculation_mutation'
    `);
    const hasP0001_1 = check1.rows[0].prosrc.includes("ERRCODE = 'P0001'");
    console.log(`  prevent_calculation_mutation: ${hasP0001_1 ? '✓ P0001' : '✗ STILL HAS RAISE_EXCEPTION'}`);

    const check2 = await pool.query(`
      SELECT prosrc FROM pg_proc WHERE proname = 'prevent_ghg_ledger_mutation'
    `);
    const hasP0001_2 = check2.rows[0].prosrc.includes("ERRCODE = 'P0001'");
    console.log(`  prevent_ghg_ledger_mutation: ${hasP0001_2 ? '✓ P0001' : '✗ STILL HAS RAISE_EXCEPTION'}`);

    const check3 = await pool.query(`
      SELECT prosrc FROM pg_proc WHERE proname = 'prevent_emission_calculations_mutation'
    `);
    const hasP0001_3 = check3.rows[0].prosrc.includes("ERRCODE = 'P0001'");
    console.log(`  prevent_emission_calculations_mutation: ${hasP0001_3 ? '✓ P0001' : '✗ STILL HAS RAISE_EXCEPTION'}`);

    if (hasP0001_1 && hasP0001_2 && hasP0001_3) {
      console.log('\n✅ All trigger functions fixed successfully!');
    } else {
      console.log('\n❌ Some triggers still have issues');
    }

  } catch (error) {
    console.error('\n❌ Error fixing triggers:', error.message);
    console.error(error.stack);
  } finally {
    await pool.end();
  }
}

fixTriggers();