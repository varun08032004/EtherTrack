-- 074_fix_final_duplicate.sql
-- Fix the remaining manual test entry

-- ─────────────────────────────────────────────────────────────────────────────
-- Temporarily disable immutability trigger
-- ─────────────────────────────────────────────────────────────────────────────
DROP TRIGGER IF EXISTS trg_prevent_ghg_ledger_mutation ON ghg_ledger;

-- ─────────────────────────────────────────────────────────────────────────────
-- CLASSIFY THE MANUAL TEST ENTRY AS AUTHORITATIVE
-- ─────────────────────────────────────────────────────────────────────────────
UPDATE ghg_ledger
SET classification = 'AUTHORITATIVE'
WHERE calculation_id = 'f6a3289c-ec2e-4f86-bcdf-1f2698ff855a'
  AND factor_version_id = 'f4605f01-1d66-4f3b-be55-6a9c5ae7a623'
  AND classification = 'INVALID_HISTORICAL';

-- ─────────────────────────────────────────────────────────────────────────────
-- Re-enable immutability trigger
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TRIGGER trg_prevent_ghg_ledger_mutation
    BEFORE UPDATE OR DELETE ON ghg_ledger
    FOR EACH ROW EXECUTE FUNCTION prevent_ghg_ledger_mutation();

COMMIT;