-- 044_add_unit_conversion_column.sql
-- Add unit_conversion column to emission_calculations

ALTER TABLE emission_calculations
    ADD COLUMN IF NOT EXISTS unit_conversion JSONB;

COMMENT ON COLUMN emission_calculations.unit_conversion IS 'Unit conversion details applied during calculation';

COMMIT;