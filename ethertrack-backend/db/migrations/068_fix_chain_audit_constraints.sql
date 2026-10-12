-- 068_fix_chain_audit_constraints.sql
-- Fix ghg_ledger_chain and ghg_audit_log constraints to support ledger actions

-- ─────────────────────────────────────────────────────────────────────────────
-- FIX GHG LEDGER CHAIN ACTION CONSTRAINT
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE ghg_ledger_chain DROP CONSTRAINT IF EXISTS ghg_ledger_chain_action_check;

ALTER TABLE ghg_ledger_chain ADD CONSTRAINT ghg_ledger_chain_action_check
    CHECK (action = ANY (ARRAY[
        'add'::text, 
        'delete'::text,
        'LEDGER_POST'::text,
        'LEDGER_REVERSE'::text,
        'LEDGER_SUPERSEDE'::text
    ]));

-- ─────────────────────────────────────────────────────────────────────────────
-- FIX GHG AUDIT LOG - Ensure it can store our action types
-- ─────────────────────────────────────────────────────────────────────────────
-- No constraint on ghg_audit_log.action currently, but let's verify the table works

COMMIT;