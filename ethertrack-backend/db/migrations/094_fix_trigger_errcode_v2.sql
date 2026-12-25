-- 085_fix_trigger_errcode_v2.sql
-- P0 Fix: Replace invalid ERRCODE = 'RAISE_EXCEPTION' with valid PostgreSQL ERRCODE = 'P0001'
-- in all trigger functions across the database

-- ============================================================
-- 1. Fix prevent_calculation_mutation (emission_calculations)
-- Original: 041_calculation_persistence_immutability.sql, 043_fix_trigger_delete.sql
-- ============================================================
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
    -- Only enforce on updates, not inserts
    IF TG_OP = 'UPDATE' THEN
        -- Check if the old record was SUCCESS
        IF OLD.status = 'SUCCESS' THEN
            -- Prevent any change to immutable fields
            FOREACH field IN ARRAY immutable_fields LOOP
                EXECUTE format('SELECT ($1.%I IS DISTINCT FROM $2.%I)', field, field)
                USING OLD, NEW
                INTO STRICT field;
                
                IF field IS NOT NULL THEN
                    RAISE EXCEPTION 'Immutable field % cannot be modified on SUCCESS calculation %', field, OLD.calculation_id
                        USING ERRCODE = 'P0001';
                END IF;
            END LOOP;
            
            -- Status can only transition from SUCCESS to FAILED (for corrections) but not back
            -- Actually, SUCCESS should be terminal - no status change allowed
            IF OLD.status = 'SUCCESS' AND NEW.status IS DISTINCT FROM OLD.status THEN
                RAISE EXCEPTION 'Calculation with status SUCCESS is immutable and cannot change status'
                    USING ERRCODE = 'P0001';
            END IF;
        END IF;
        
        RETURN NEW;
    END IF;
    
    -- Prevent deletion of SUCCESS calculations
    IF TG_OP = 'DELETE' AND OLD.status = 'SUCCESS' THEN
        RAISE EXCEPTION 'SUCCESS calculations cannot be deleted'
            USING ERRCODE = 'P0001';
    END IF;
    
    -- For DELETE of non-SUCCESS records, allow the delete by returning OLD
    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_prevent_calculation_mutation ON emission_calculations;
CREATE TRIGGER trg_prevent_calculation_mutation
    BEFORE UPDATE OR DELETE ON emission_calculations
    FOR EACH ROW EXECUTE FUNCTION prevent_calculation_mutation();

-- ============================================================
-- 2. Fix prevent_ghg_ledger_mutation (ghg_ledger)
-- Original: 060_ghg_ledger.sql
-- ============================================================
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
BEGIN
    IF TG_OP = 'UPDATE' THEN
        -- Prevent any change to immutable fields on POSTED entries
        IF OLD.state = 'POSTED' THEN
            FOREACH field IN ARRAY immutable_fields LOOP
                EXECUTE format('SELECT ($1.%I IS DISTINCT FROM $2.%I)', field, field)
                USING OLD, NEW
                INTO STRICT field;
                
                IF field IS NOT NULL THEN
                    RAISE EXCEPTION 'Immutable field % cannot be modified on POSTED ledger entry %', field, OLD.ledger_id
                        USING ERRCODE = 'P0001';
                END IF;
            END LOOP;
            
            -- State transitions: POSTED → REVERSED/SUPERSEDED allowed, but not back
            IF OLD.state = 'POSTED' AND NEW.state = 'POSTED' THEN
                -- Allow if only updated_at changed (handled by trigger below)
            ELSIF OLD.state = 'POSTED' AND NEW.state IN ('REVERSED', 'SUPERSEDED') THEN
                -- Valid state transition - require reversal/supersession reason
                IF NEW.reversal_reason IS NULL AND NEW.supersession_reason IS NULL THEN
                    RAISE EXCEPTION 'State transition from POSTED to % requires reversal_reason or supersession_reason', NEW.state
                        USING ERRCODE = 'P0001';
                END IF;
            ELSIF OLD.state IN ('REVERSED', 'SUPERSEDED') THEN
                -- Terminal states - no further transitions
                RAISE EXCEPTION 'Ledger entry in state % is terminal and cannot be modified', OLD.state
                    USING ERRCODE = 'P0001';
            END IF;
        END IF;
        
        -- Prevent deletion of any ledger entry
        IF TG_OP = 'DELETE' THEN
            RAISE EXCEPTION 'GHG Ledger entries cannot be deleted'
                USING ERRCODE = 'P0001';
        END IF;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_prevent_ghg_ledger_mutation ON ghg_ledger;
CREATE TRIGGER trg_prevent_ghg_ledger_mutation
    BEFORE UPDATE OR DELETE ON ghg_ledger
    FOR EACH ROW EXECUTE FUNCTION prevent_ghg_ledger_mutation();

-- ============================================================
-- 3. Fix prevent_emission_calculations_mutation (emission_calculations)
-- Original: 20261012090001, 20261012090002_rest, 20261012090004_step2
-- ============================================================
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
BEGIN
    IF TG_OP = 'UPDATE' THEN
        -- Prevent any change to immutable fields on SUCCESS entries
        IF OLD.state = 'SUCCESS' THEN
            FOREACH field IN ARRAY immutable_fields LOOP
                EXECUTE format('SELECT ($1.%I IS DISTINCT FROM $2.%I)', field, field)
                USING OLD, NEW
                INTO STRICT field;
                
                IF field IS NOT NULL THEN
                    RAISE EXCEPTION 'Immutable field % cannot be modified on SUCCESS calculation %', field, OLD.calculation_id
                        USING ERRCODE = 'P0001';
                END IF;
            END LOOP;
            
            -- State transitions: SUCCESS -> FAILED/REVERSED allowed with reason, but not back to SUCCESS
            IF OLD.state = 'SUCCESS' AND NEW.state = 'SUCCESS' THEN
                -- Allow only updated_at change (handled by separate trigger)
            ELSIF OLD.state = 'SUCCESS' AND NEW.state IN ('FAILED', 'REVERSED', 'SUPERSEDED') THEN
                -- Valid state transition
            ELSIF OLD.state IN ('FAILED', 'REVERSED', 'SUPERSEDED') THEN
                -- Terminal states - no further transitions
                RAISE EXCEPTION 'Calculation in state % is terminal and cannot be modified', OLD.state
                    USING ERRCODE = 'P0001';
            END IF;
        END IF;
        
        -- Prevent deletion of any calculation entry
        IF TG_OP = 'DELETE' THEN
            RAISE EXCEPTION 'Emission calculations cannot be deleted'
                USING ERRCODE = 'P0001';
        END IF;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_prevent_emission_calculations_mutation ON emission_calculations;
CREATE TRIGGER trg_prevent_emission_calculations_mutation
    BEFORE UPDATE OR DELETE ON emission_calculations
    FOR EACH ROW EXECUTE FUNCTION prevent_emission_calculations_mutation();

-- ============================================================
-- 4. Fix prevent_ghg_ledger_mutation - the 043 fix attempt
-- ============================================================
-- The 043_fix_trigger_delete.sql also had the same issue, already fixed above in #1

COMMIT;