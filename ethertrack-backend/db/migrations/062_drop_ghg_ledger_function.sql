-- 062_drop_ghg_ledger_function.sql
-- Milestone 5.10.1: Drop the problematic PL/pgSQL function and use direct INSERT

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

COMMIT;