-- 068_fix_chain_audit_constraints.sql
-- Fix ghg_ledger_chain and ghg_audit_log constraints to support ledger actions

-- ─────────────────────────────────────────────────────────────────────────────
-- CREATE GHG LEDGER CHAIN TABLE (if not exists)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS ghg_ledger_chain (
    chain_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           UUID REFERENCES users(id),
    scope_id          TEXT NOT NULL,
    year              INT NOT NULL,
    action            TEXT NOT NULL,
    record_count      INT DEFAULT 1,
    record_ids        TEXT[],
    activities        TEXT[],
    co2e_delta        NUMERIC(20,6),
    actor             TEXT,
    hash              CHAR(64) NOT NULL,
    prev_hash         CHAR(64) NOT NULL,
    created_at        TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ghg_ledger_chain_user_scope_year ON ghg_ledger_chain(user_id, scope_id, year);
CREATE INDEX IF NOT EXISTS idx_ghg_ledger_chain_scope_year ON ghg_ledger_chain(scope_id, year);
CREATE INDEX IF NOT EXISTS idx_ghg_ledger_chain_hash ON ghg_ledger_chain(hash);
CREATE INDEX IF NOT EXISTS idx_ghg_ledger_chain_prev_hash ON ghg_ledger_chain(prev_hash);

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
-- CREATE GHG AUDIT LOG TABLE (if not exists)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS ghg_audit_log (
    log_id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID REFERENCES users(id),
    scope_id        TEXT NOT NULL,
    year            INT NOT NULL,
    action          TEXT NOT NULL,
    message         TEXT,
    meta            JSONB DEFAULT '{}',
    hash            CHAR(64) NOT NULL,
    prev_hash       CHAR(64) NOT NULL,
    chain_status    TEXT DEFAULT 'pending',
    created_at      TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ghg_audit_log_user_scope_year ON ghg_audit_log(user_id, scope_id, year);
CREATE INDEX IF NOT EXISTS idx_ghg_audit_log_scope_year ON ghg_audit_log(scope_id, year);
CREATE INDEX IF NOT EXISTS idx_ghg_audit_log_hash ON ghg_audit_log(hash);
CREATE INDEX IF NOT EXISTS idx_ghg_audit_log_prev_hash ON ghg_audit_log(prev_hash);

COMMIT;