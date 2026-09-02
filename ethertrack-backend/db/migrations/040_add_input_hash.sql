-- 040_add_input_hash.sql
-- Phase 4: Add input_hash column for provenance completeness

ALTER TABLE emission_calculations
    ADD COLUMN IF NOT EXISTS input_hash VARCHAR(64);

-- Add index for input_hash lookups
CREATE INDEX IF NOT EXISTS idx_emission_calculations_input_hash ON emission_calculations(input_hash);

-- Add comment
COMMENT ON COLUMN emission_calculations.input_hash IS 'SHA-256 hash of canonical input parameters for tamper detection';

COMMIT;