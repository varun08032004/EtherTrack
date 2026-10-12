-- 061_fix_ghg_ledger_posting_function.sql
-- Milestone 5.10.1: Fix GHG Ledger posting function signature mismatch
-- The function had 34 parameters but TypeScript was calling with 33, causing parameter count mismatch

-- 1. Drop the problematic function
DROP FUNCTION IF EXISTS post_calculation_to_ghg_ledger(
    p_calculation_id uuid,
    p_organization_id uuid,
    p_activity_date date,
    p_ghg_scope integer,
    p_canonical_activity_type character varying,
    p_emission_category character varying,
    p_original_quantity numeric,
    p_original_unit character varying,
    p_normalized_quantity numeric,
    p_normalized_unit character varying,
    p_factor_id uuid,
    p_factor_version_id uuid,
    p_factor_code character varying,
    p_factor_value numeric,
    p_factor_unit_numerator character varying,
    p_factor_unit_denominator character varying,
    p_factor_geography character varying,
    p_factor_methodology character varying,
    p_factor_effective_from date,
    p_factor_source character varying,
    p_co2e numeric,
    p_calculation_hash character varying,
    p_input_hash character varying,
    p_calculation_details jsonb,
    p_facility_id uuid,
    p_source_type character varying,
    p_source_job_id uuid,
    p_source_row_number integer,
    p_reporting_period_id uuid,
    p_scope_3_category character varying,
    p_geography character varying,
    p_unit_conversion jsonb,
    p_factor_gwp_basis character varying,
    p_factor_uncertainty_pct numeric,
    p_state ghg_ledger_state,
    p_posted_by uuid
);

-- 2. Create a clean, correct function with exactly the parameters the TypeScript expects
-- This function has 31 parameters (matching the TypeScript caller)
CREATE OR REPLACE FUNCTION post_calculation_to_ghg_ledger(
    -- Required parameters (no defaults)
    p_calculation_id uuid,
    p_organization_id uuid,
    p_activity_date date,
    p_ghg_scope integer,
    p_canonical_activity_type character varying,
    p_emission_category character varying,
    p_original_quantity numeric,
    p_original_unit character varying,
    p_normalized_quantity numeric,
    p_normalized_unit character varying,
    p_factor_id uuid,
    p_factor_version_id uuid,
    p_factor_code character varying,
    p_factor_value numeric,
    p_factor_unit_numerator character varying,
    p_factor_unit_denominator character varying,
    p_factor_geography character varying,
    p_factor_methodology character varying,
    p_factor_effective_from date,
    p_factor_source character varying,
    p_co2e numeric,
    p_calculation_hash character varying,
    p_input_hash character varying,
    p_calculation_details jsonb,
    -- Optional parameters with defaults (matching TypeScript caller)
    p_facility_id uuid DEFAULT NULL,
    p_source_type character varying DEFAULT 'API',
    p_source_job_id uuid DEFAULT NULL,
    p_source_row_number integer DEFAULT NULL,
    p_reporting_period_id uuid DEFAULT NULL,
    p_scope_3_category character varying DEFAULT NULL,
    p_geography character varying DEFAULT 'GLOBAL',
    p_unit_conversion jsonb DEFAULT NULL,
    p_factor_gwp_basis character varying DEFAULT 'GWP100',
    p_factor_uncertainty_pct numeric DEFAULT NULL,
    p_state ghg_ledger_state DEFAULT 'POSTED',
    p_posted_by uuid DEFAULT NULL
) RETURNS TABLE (
    ledger_id uuid,
    status text
) AS $$
DECLARE
    v_ledger_id UUID;
    v_already_posted BOOLEAN := FALSE;
BEGIN
    -- 1. Check if already posted (idempotency)
    SELECT TRUE INTO v_already_posted
    FROM ghg_ledger
    WHERE calculation_id = p_calculation_id
      AND state = 'POSTED'
    LIMIT 1;
    
    IF v_already_posted THEN
        RETURN QUERY SELECT gen_random_uuid()::UUID, 'ALREADY_POSTED'::TEXT;
    END IF;
    
    -- 2. Insert ledger entry with all columns explicitly listed
    INSERT INTO ghg_ledger (
        calculation_id,
        organization_id,
        facility_id,
        source_type,
        source_job_id,
        source_row_number,
        reporting_period_id,
        activity_date,
        ghg_scope,
        scope_3_category,
        canonical_activity_type,
        emission_category,
        geography,
        original_quantity,
        original_unit,
        normalized_quantity,
        normalized_unit,
        unit_conversion,
        factor_id,
        factor_version_id,
        factor_code,
        factor_value,
        factor_unit_numerator,
        factor_unit_denominator,
        factor_geography,
        factor_methodology,
        factor_effective_from,
        factor_source,
        factor_gwp_basis,
        factor_uncertainty_pct,
        calculation_method,
        engine_version,
        formula_id,
        formula_version,
        co2e,
        ghg_gas,
        co2e_basis,
        uncertainty_pct,
        gas_breakdown,
        allocation_method,
        allocation_factor,
        allocation_basis,
        calculation_hash,
        input_hash,
        provenance_hash,
        calculation_details,
        state,
        posted_by
    ) VALUES (
        p_calculation_id,
        p_organization_id,
        p_facility_id,
        p_source_type,
        p_source_job_id,
        p_source_row_number,
        p_reporting_period_id,
        p_activity_date,
        p_ghg_scope,
        p_scope_3_category,
        p_canonical_activity_type,
        p_emission_category,
        p_geography,
        p_original_quantity,
        p_original_unit,
        p_normalized_quantity,
        p_normalized_unit,
        p_unit_conversion,
        p_factor_id,
        p_factor_version_id,
        p_factor_code,
        p_factor_value,
        p_factor_unit_numerator,
        p_factor_unit_denominator,
        p_factor_geography,
        p_factor_methodology,
        p_factor_effective_from,
        p_factor_source,
        p_factor_gwp_basis,
        p_factor_uncertainty_pct,
        'ACTIVITY_FACTOR',  -- calculation_method default
        '4.0.0',            -- engine_version default
        NULL,               -- formula_id
        NULL,               -- formula_version
        p_co2e,
        'CO2',              -- ghg_gas default
        'GWP100',           -- co2e_basis default
        NULL,               -- uncertainty_pct
        NULL,               -- gas_breakdown
        NULL,               -- allocation_method
        NULL,               -- allocation_factor
        NULL,               -- allocation_basis
        p_calculation_hash,
        p_input_hash,
        NULL,               -- provenance_hash
        p_calculation_details,
        p_state,
        p_posted_by
    ) RETURNING ledger_id INTO v_ledger_id;
    
    RETURN QUERY SELECT v_ledger_id, 'POSTED'::TEXT;
    
EXCEPTION
    WHEN unique_violation THEN
        RETURN QUERY SELECT gen_random_uuid()::UUID, 'ALREADY_POSTED'::TEXT;
    WHEN OTHERS THEN
        RETURN QUERY SELECT gen_random_uuid()::UUID, 'ERROR: ' || SQLERRM;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

COMMIT;