-- Migration: Add DEFRA_2024 to emission_factor_source enum

BEGIN;

DO $$
BEGIN
    ALTER TYPE emission_factor_source ADD VALUE 'DEFRA_2024';
EXCEPTION
    WHEN duplicate_object THEN
        -- Enum value already exists, ignore
        NULL;
END $$;

COMMIT;