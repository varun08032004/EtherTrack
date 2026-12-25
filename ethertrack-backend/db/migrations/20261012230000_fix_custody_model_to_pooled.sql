-- Migration: Set custody_model to 'pooled' for all existing credits
-- Date: 2026-10-12
-- Description: The wallet-free architecture requires all credits to be in pooled custody.
-- This updates existing credits from the default 'self' to 'pooled'.

BEGIN;

-- Update all existing carbon_batches to pooled custody
UPDATE carbon_batches 
SET custody_model = 'pooled',
    updated_at = NOW()
WHERE custody_model = 'self' OR custody_model IS NULL;

-- Also update the default for future inserts
ALTER TABLE carbon_batches 
ALTER COLUMN custody_model SET DEFAULT 'pooled';

COMMIT;