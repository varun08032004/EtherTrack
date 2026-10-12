-- 072_fix_backfill_factor_version.sql
-- Fix factor_version_id for backfilled entries to match emission_factor_versions

-- ─────────────────────────────────────────────────────────────────────────────
-- Temporarily disable immutability trigger
-- ─────────────────────────────────────────────────────────────────────────────
DROP TRIGGER IF EXISTS trg_prevent_ghg_ledger_mutation ON ghg_ledger;

-- ─────────────────────────────────────────────────────────────────────────────
-- FIX FACTOR_VERSION_ID FOR BACKFILLED ENTRIES
-- ─────────────────────────────────────────────────────────────────────────────
UPDATE ghg_ledger gl
SET factor_version_id = efv.version_id
FROM emission_factor_versions efv
WHERE gl.factor_id = efv.factor_id
  AND gl.factor_version_id = gl.factor_id
  AND gl.posted_by = 'c83408a5-926c-4c45-b9c8-48e1c35d3c20'
  AND efv.created_at = (
    SELECT MAX(created_at) FROM emission_factor_versions 
    WHERE factor_id = gl.factor_id
  );

-- ─────────────────────────────────────────────────────────────────────────────
-- Re-enable immutability trigger
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TRIGGER trg_prevent_ghg_ledger_mutation
    BEFORE UPDATE OR DELETE ON ghg_ledger
    FOR EACH ROW EXECUTE FUNCTION prevent_ghg_ledger_mutation();

-- ─────────────────────────────────────────────────────────────────────────────
-- RE-CLASSIFY
-- ─────────────────────────────────────────────────────────────────────────────
UPDATE ghg_ledger
SET classification = CASE
    WHEN state = 'POSTED' 
         AND EXISTS (
             SELECT 1 FROM emission_calculations ec
             WHERE ec.calculation_id = ghg_ledger.calculation_id
               AND ec.status = 'SUCCESS'
         )
         AND co2e = (SELECT ec.co2e FROM emission_calculations ec WHERE ec.calculation_id = ghg_ledger.calculation_id)
         AND factor_version_id = (SELECT ec.factor_version_id FROM emission_calculations ec WHERE ec.calculation_id = ghg_ledger.calculation_id)
         AND calculation_hash = (SELECT ec.calculation_hash FROM emission_calculations ec WHERE ec.calculation_id = ghg_ledger.calculation_id)
         AND organization_id = (SELECT ec.org_id FROM emission_calculations ec WHERE ec.calculation_id = ghg_ledger.calculation_id)
    THEN 'AUTHORITATIVE'::ghg_ledger_classification
    WHEN state = 'REVERSED'
    THEN 'REVERSED'::ghg_ledger_classification
    WHEN state = 'SUPERSEDED'
    THEN 'SUPERSEDED'::ghg_ledger_classification
    ELSE 'INVALID_HISTORICAL'::ghg_ledger_classification
END
WHERE classification IN ('NON_AUTHORITATIVE', 'INVALID_HISTORICAL');

COMMIT;