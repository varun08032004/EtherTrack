-- 081_get_conversion_at_date_and_calc_immutability.sql
-- P0 Fixes: Missing conversion function + calculation immutability
-- 1. get_conversion_at_date() - required by UnitConversionService
-- 2. Immutability trigger on emission_calculations (mirrors ghg_ledger)

-- ============================================================
-- 1. get_conversion_at_date FUNCTION
-- Returns active conversion between two units at a given date
-- Supports methodology/version filtering for point-in-time resolution
-- ============================================================
CREATE OR REPLACE FUNCTION get_conversion_at_date(
    p_from_unit_code VARCHAR(50),
    p_to_unit_code VARCHAR(50),
    p_resolution_date DATE,
    p_methodology_template_code VARCHAR(50) DEFAULT NULL,
    p_methodology_version VARCHAR(50) DEFAULT NULL
) RETURNS TABLE (
    conversion_id UUID,
    from_unit_code VARCHAR(50),
    to_unit_code VARCHAR(50),
    multiplier NUMERIC(20, 10),
    offset_value NUMERIC(20, 10),
    methodology_template_code VARCHAR(50),
    methodology_version VARCHAR(50),
    version VARCHAR(20),
    source VARCHAR(50),
    source_version VARCHAR(50),
    source_document_url TEXT,
    uncertainty_pct NUMERIC(5, 2),
    quality_rating VARCHAR(20)
) AS $$
BEGIN
    -- Use a single query with UNION ALL and precedence ordering
    -- The first matching row (highest precedence) wins
    RETURN QUERY
    WITH direct_conv AS (
        -- Priority 1: Direct conversion in unit_conversions table
        SELECT 
            uc.conversion_id,
            uc.from_unit_code,
            uc.to_unit_code,
            uc.multiplier,
            uc.offset_value,
            uc.methodology_template_code,
            uc.methodology_version,
            uc.version,
            uc.source,
            uc.source_version,
            uc.source_document_url,
            uc.uncertainty_pct,
            uc.quality_rating,
            1 as precedence
        FROM unit_conversions uc
        WHERE uc.from_unit_code = p_from_unit_code
          AND uc.to_unit_code = p_to_unit_code
          AND uc.is_active = TRUE
          AND uc.effective_from <= p_resolution_date
          AND (uc.effective_to IS NULL OR uc.effective_to >= p_resolution_date)
          AND (p_methodology_template_code IS NULL OR uc.methodology_template_code = p_methodology_template_code)
          AND (p_methodology_version IS NULL OR uc.methodology_version = p_methodology_version)
    ),
    reverse_conv AS (
        -- Priority 2: Reverse conversion inverted
        SELECT 
            uc.conversion_id,
            uc.to_unit_code as from_unit_code,
            uc.from_unit_code as to_unit_code,
            (1 / uc.multiplier) as multiplier,
            (-uc.offset_value / uc.multiplier) as offset_value,
            uc.methodology_template_code,
            uc.methodology_version,
            uc.version,
            uc.source,
            uc.source_version,
            uc.source_document_url,
            uc.uncertainty_pct,
            uc.quality_rating,
            2 as precedence
        FROM unit_conversions uc
        WHERE uc.from_unit_code = p_to_unit_code
          AND uc.to_unit_code = p_from_unit_code
          AND uc.is_active = TRUE
          AND uc.effective_from <= p_resolution_date
          AND (uc.effective_to IS NULL OR uc.effective_to >= p_resolution_date)
          AND (p_methodology_template_code IS NULL OR uc.methodology_template_code = p_methodology_template_code)
          AND (p_methodology_version IS NULL OR uc.methodology_version = p_methodology_version)
    ),
    base_unit_path AS (
        -- Priority 3: Both units reference same base unit
        SELECT 
            gen_random_uuid() as conversion_id,
            p_from_unit_code as from_unit_code,
            p_to_unit_code as to_unit_code,
            (to_unit.multiplier_to_base / from_unit.multiplier_to_base) as multiplier,
            (to_unit.offset_value - from_unit.offset_value) / from_unit.multiplier_to_base as offset_value,
            NULL as methodology_template_code,
            NULL as methodology_version,
            'BASE_UNIT_DERIVATION' as version,
            'SYSTEM' as source,
            NULL as source_version,
            NULL as source_document_url,
            0 as uncertainty_pct,
            'EXACT' as quality_rating,
            3 as precedence
        FROM units from_unit
        JOIN units to_unit ON to_unit.base_unit_id = from_unit.base_unit_id
        WHERE from_unit.unit_code = p_from_unit_code
          AND to_unit.unit_code = p_to_unit_code
          AND from_unit.is_active = TRUE
          AND to_unit.is_active = TRUE
          AND from_unit.base_unit_id IS NOT NULL
          AND to_unit.base_unit_id IS NOT NULL
    ),
    base_to_base AS (
        -- Priority 4: Both are base units with direct conversion
        SELECT 
            uc.conversion_id,
            uc.from_unit_code,
            uc.to_unit_code,
            uc.multiplier,
            uc.offset_value,
            uc.methodology_template_code,
            uc.methodology_version,
            uc.version,
            uc.source,
            uc.source_version,
            uc.source_document_url,
            uc.uncertainty_pct,
            uc.quality_rating,
            4 as precedence
        FROM unit_conversions uc
        JOIN units u_from ON u_from.unit_code = uc.from_unit_code
        JOIN units u_to ON u_to.unit_code = uc.to_unit_code
        WHERE uc.from_unit_code = p_from_unit_code
          AND uc.to_unit_code = p_to_unit_code
          AND uc.is_active = TRUE
          AND uc.effective_from <= p_resolution_date
          AND (uc.effective_to IS NULL OR uc.effective_to >= p_resolution_date)
          AND u_from.base_unit_id IS NULL
          AND u_to.base_unit_id IS NULL
    )
    SELECT 
        conversion_id,
        from_unit_code,
        to_unit_code,
        multiplier,
        offset_value,
        methodology_template_code,
        methodology_version,
        version,
        source,
        source_version,
        source_document_url,
        uncertainty_pct,
        quality_rating
    FROM (
        SELECT * FROM direct_conv
        UNION ALL SELECT * FROM reverse_conv
        UNION ALL SELECT * FROM base_unit_path
        UNION ALL SELECT * FROM base_to_base
    ) combined
    ORDER BY precedence
    LIMIT 1;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- 2. IMMUTABILITY TRIGGER FOR emission_calculations
-- Mirrors ghg_ledger protection: prevent mutation of SUCCESS entries
-- ============================================================

-- Add state column if not exists
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'emission_calculations' AND column_name = 'state'
    ) THEN
        ALTER TABLE emission_calculations ADD COLUMN state VARCHAR(20) DEFAULT 'SUCCESS';
    END IF;
END $$;

-- Add indexes for reconciliation
CREATE INDEX IF NOT EXISTS idx_emission_calculations_state ON emission_calculations(state);
CREATE INDEX IF NOT EXISTS idx_emission_calculations_calc_hash ON emission_calculations(calculation_hash);
CREATE INDEX IF NOT EXISTS idx_emission_calculations_input_hash ON emission_calculations(input_hash);

-- Immutability function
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
                    USING ERRCODE = 'RAISE_EXCEPTION';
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
                USING ERRCODE = 'RAISE_EXCEPTION';
            END IF;
        END IF;
        
        -- Prevent deletion of any calculation entry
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

-- Updated_at trigger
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

-- ============================================================
-- 3. ENHANCED RECONCILIATION VIEW
-- Add calculation immutability checks
-- ============================================================
CREATE OR REPLACE VIEW ghg_ledger_reconciliation AS
SELECT 
    -- Calculations side
    (SELECT COUNT(*) FROM emission_calculations WHERE status = 'SUCCESS') AS calculations_total,
    (SELECT COUNT(*) FROM ghg_ledger WHERE state = 'POSTED') AS ledger_entries_total,
    (SELECT COUNT(*) FROM emission_calculations ec 
     WHERE ec.status = 'SUCCESS' 
       AND NOT EXISTS (SELECT 1 FROM ghg_ledger gl WHERE gl.calculation_id = ec.calculation_id AND gl.state = 'POSTED')
    ) AS unposted_calculations,
    (SELECT COUNT(*) FROM ghg_ledger gl 
     WHERE gl.state = 'POSTED' 
       AND NOT EXISTS (SELECT 1 FROM emission_calculations ec WHERE ec.calculation_id = gl.calculation_id AND ec.status = 'SUCCESS')
    ) AS orphaned_ledger_entries,
    (SELECT COUNT(*) - COUNT(DISTINCT calculation_id) FROM ghg_ledger WHERE state = 'POSTED') AS duplicate_ledger_entries,
    (SELECT COUNT(*) FROM emission_calculations ec
     JOIN ghg_ledger gl ON gl.calculation_id = ec.calculation_id AND gl.state = 'POSTED'
     WHERE ec.co2e IS DISTINCT FROM gl.co2e
    ) AS amount_mismatches,
    (SELECT COUNT(*) FROM emission_calculations ec
     JOIN ghg_ledger gl ON gl.calculation_id = ec.calculation_id AND gl.state = 'POSTED'
     WHERE ec.factor_version_id IS DISTINCT FROM gl.factor_version_id
    ) AS factor_version_mismatches,
    (SELECT COUNT(*) FROM emission_calculations ec
     JOIN ghg_ledger gl ON gl.calculation_id = ec.calculation_id AND gl.state = 'POSTED'
     WHERE ec.calculation_hash IS DISTINCT FROM gl.calculation_hash
    ) AS hash_mismatches,
    (SELECT COUNT(*) FROM emission_calculations ec
     JOIN ghg_ledger gl ON gl.calculation_id = ec.calculation_id AND gl.state = 'POSTED'
     WHERE ec.org_id IS DISTINCT FROM gl.organization_id
        OR ec.date IS DISTINCT FROM gl.activity_date
    ) AS dimension_mismatches,
    -- Calculation integrity checks
    (SELECT COUNT(*) FROM emission_calculations WHERE state = 'SUCCESS' AND calculation_hash IS NULL) AS missing_calc_hash,
    (SELECT COUNT(*) FROM emission_calculations WHERE state = 'SUCCESS' AND input_hash IS NULL) AS missing_input_hash,
    (SELECT COUNT(*) FROM emission_calculations WHERE state = 'SUCCESS' AND factor_version_id IS NULL) AS missing_factor_version;