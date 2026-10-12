-- 083_fix_conversion_function_and_consolidation.sql
-- Fix get_conversion_at_date function to use correct schema
-- Update consolidation boundary service to use facilities table

BEGIN;

-- ============================================================
-- Fix get_conversion_at_date FUNCTION
-- Use correct column names (from_unit_id, to_unit_id) and join with units table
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
    RETURN QUERY
    WITH direct_conv AS (
        -- Priority 1: Direct conversion in unit_conversions table
        SELECT 
            uc.conversion_id,
            u_from.unit_code as from_unit_code,
            u_to.unit_code as to_unit_code,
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
        JOIN units u_from ON u_from.unit_id = uc.from_unit_id
        JOIN units u_to ON u_to.unit_id = uc.to_unit_id
        WHERE u_from.unit_code = p_from_unit_code
          AND u_to.unit_code = p_to_unit_code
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
            u_to.unit_code as from_unit_code,
            u_from.unit_code as to_unit_code,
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
        JOIN units u_from ON u_from.unit_id = uc.from_unit_id
        JOIN units u_to ON u_to.unit_id = uc.to_unit_id
        WHERE u_from.unit_code = p_to_unit_code
          AND u_to.unit_code = p_from_unit_code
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
            u_from.unit_code as from_unit_code,
            u_to.unit_code as to_unit_code,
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
        JOIN units u_from ON u_from.unit_id = uc.from_unit_id
        JOIN units u_to ON u_to.unit_id = uc.to_unit_id
        WHERE u_from.unit_code = p_from_unit_code
          AND u_to.unit_code = p_to_unit_code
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
-- Add control_type and ownership_type to business_units if not exists
-- (These are needed for consolidation boundary - operational control)
-- ============================================================
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'business_units' AND column_name = 'control_type'
    ) THEN
        ALTER TABLE business_units ADD COLUMN control_type VARCHAR(50);
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'business_units' AND column_name = 'ownership_type'
    ) THEN
        ALTER TABLE business_units ADD COLUMN ownership_type VARCHAR(50);
    END IF;
END $$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'business_units' AND column_name = 'equity_share_pct'
    ) THEN
        ALTER TABLE business_units ADD COLUMN equity_share_pct NUMERIC(5,2);
    END IF;
END $$;

-- ============================================================
-- Add metadata column to facilities if not exists
-- (For DG context hints and reconciliation)
-- ============================================================
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns 
        WHERE table_name = 'facilities' AND column_name = 'metadata'
    ) THEN
        ALTER TABLE facilities ADD COLUMN metadata JSONB;
    END IF;
END $$;

-- ============================================================
-- Add indexes for the new columns
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_business_units_control_type ON business_units(control_type);
CREATE INDEX IF NOT EXISTS idx_business_units_ownership_type ON business_units(ownership_type);
CREATE INDEX IF NOT EXISTS idx_facilities_control_type ON facilities(control_type);
CREATE INDEX IF NOT EXISTS idx_facilities_ownership_type ON facilities(ownership_type);

COMMIT;