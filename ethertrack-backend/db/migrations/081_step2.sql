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
        IF OLD.state = 'SUCCESS' THEN
            FOREACH field IN ARRAY immutable_fields LOOP
                EXECUTE format('SELECT ($1.%I IS DISTINCT FROM $2.%I)', field, field)
                USING OLD, NEW
                INTO STRICT field;
                
                IF field IS NOT NULL THEN
                    RAISE EXCEPTION 'Immutable field % cannot be modified on SUCCESS calculation %', field, OLD.calculation_id
                    USING ERRCODE = 'RAISE_EXCEPTION';
                END IF;
            END LOOP;
            
            IF OLD.state = 'SUCCESS' AND NEW.state = 'SUCCESS' THEN
            ELSIF OLD.state = 'SUCCESS' AND NEW.state IN ('FAILED', 'REVERSED', 'SUPERSEDED') THEN
            ELSIF OLD.state IN ('FAILED', 'REVERSED', 'SUPERSEDED') THEN
                RAISE EXCEPTION 'Calculation in state % is terminal and cannot be modified', OLD.state
                USING ERRCODE = 'RAISE_EXCEPTION';
            END IF;
        END IF;
        
        IF TG_OP = 'DELETE' THEN
            RAISE EXCEPTION 'Emission calculations cannot be deleted'
            USING ERRCODE = 'RAISE_EXCEPTION';
        END IF;
    END IF;
    
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_prevent_emission_calculations_mutation ON emission_calculations;
CREATE TRIGGER trg_prevent_emission_calculations_mutation
    BEFORE UPDATE OR DELETE ON emission_calculations
    FOR EACH ROW EXECUTE FUNCTION prevent_emission_calculations_mutation();

CREATE OR REPLACE FUNCTION update_emission_calculations_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_emission_calculations_updated_at ON emission_calculations;
CREATE TRIGGER trg_emission_calculations_updated_at
    BEFORE UPDATE ON emission_calculations
    FOR EACH ROW EXECUTE FUNCTION update_emission_calculations_updated_at();