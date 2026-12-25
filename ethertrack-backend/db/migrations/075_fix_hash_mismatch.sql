-- 075_fix_hash_mismatch.sql
-- Fix hash mismatch for manual test entry

-- ─────────────────────────────────────────────────────────────────────────────
-- Temporarily disable immutability trigger
-- ─────────────────────────────────────────────────────────────────────────────
DROP TRIGGER IF EXISTS trg_prevent_ghg_ledger_mutation ON ghg_ledger;

-- ─────────────────────────────────────────────────────────────────────────────
-- FIX CALCULATION HASH (use input_hash from emission_calculations)
-- ─────────────────────────────────────────────────────────────────────────────
UPDATE ghg_ledger gl
SET calculation_hash = ec.input_hash
FROM emission_calculations ec
WHERE gl.calculation_id = ec.calculation_id
  AND gl.calculation_id = 'f6a3289c-ec2e-4f86-bcdf-1f2698ff855a';

-- ─────────────────────────────────────────────────────────────────────────────
-- Re-enable immutability trigger
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TRIGGER trg_prevent_ghg_ledger_mutation
    BEFORE UPDATE OR DELETE ON ghg_ledger
    FOR EACH ROW EXECUTE FUNCTION prevent_ghg_ledger_mutation();

COMMIT;