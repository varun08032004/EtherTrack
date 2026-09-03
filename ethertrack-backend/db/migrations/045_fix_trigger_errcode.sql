-- 045_fix_trigger_errcode.sql
-- Fix the trigger function to use valid SQLSTATE error codes

DROP TRIGGER IF EXISTS trg_prevent_calculation_mutation ON emission_calculations;

CREATE OR REPLACE FUNCTION prevent_calculation_mutation()
RETURNS TRIGGER AS $func$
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
                    RAISE EXCEPTION 'Immutable field % cannot be modified on SUCCESS calculation %', field, OLD.calculation_id;
                END IF;
            END LOOP;
            
            -- Status can only transition from SUCCESS to FAILED (for corrections) but not back
            -- Actually, SUCCESS should be terminal - no status change allowed
            IF OLD.status = 'SUCCESS' AND NEW.status IS DISTINCT FROM OLD.status THEN
                RAISE EXCEPTION 'Calculation with status SUCCESS is immutable and cannot change status';
            END IF;
        END IF;
        
        RETURN NEW;
    END IF;
    
    -- Prevent deletion of SUCCESS calculations
    IF TG_OP = 'DELETE' AND OLD.status = 'SUCCESS' THEN
        RAISE EXCEPTION 'SUCCESS calculations cannot be deleted';
    END IF;
    
    -- For DELETE of non-SUCCESS records, allow the delete by returning OLD
    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;
    
    RETURN NEW;
END;
$func$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER trg_prevent_calculation_mutation
    BEFORE UPDATE OR DELETE ON emission_calculations
    FOR EACH ROW EXECUTE FUNCTION prevent_calculation_mutation();

COMMIT;