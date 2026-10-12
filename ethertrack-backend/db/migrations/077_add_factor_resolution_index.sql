-- 077_add_factor_resolution_index.sql
-- Add composite index for factor resolution query optimization

-- ─────────────────────────────────────────────────────────────────────────────
-- COMPOSITE INDEX FOR FACTOR RESOLUTION
-- ─────────────────────────────────────────────────────────────────────────────
-- The factor resolution query filters on:
--   ac.category_code, ef.ghg_scope, ef.geography, ef.is_active, ef.effective_from, ef.effective_to
--   plus optional: ef.factor_code, ef.sector, mt.version, ef.is_custom/ef.created_by
-- This composite index covers the most common filter combination
CREATE INDEX IF NOT EXISTS idx_emission_factors_resolution
    ON emission_factors (category, ghg_scope, geography, is_active, effective_from, effective_to)
    WHERE is_active = TRUE;

-- Also add index on activity_categories for the join
CREATE INDEX IF NOT EXISTS idx_activity_categories_factor_lookup
    ON activity_categories (suggested_factor_id, template_id, category_code, ghg_scope);

-- Index on emission_factor_versions for the join
CREATE INDEX IF NOT EXISTS idx_emission_factor_versions_lookup
    ON emission_factor_versions (factor_id, effective_from, effective_to);

COMMIT;