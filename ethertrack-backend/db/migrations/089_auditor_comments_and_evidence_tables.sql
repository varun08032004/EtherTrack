-- 089_auditor_comments_and_evidence_tables.sql
-- Tables for auditor comments, findings, and evidence package support

BEGIN;

-- Auditor Comments Table
-- Stores auditor comments/findings that do NOT alter authoritative calculations
CREATE TABLE IF NOT EXISTS auditor_comments (
    comment_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    target_type       VARCHAR(50) NOT NULL CHECK (target_type IN ('calculation', 'ledger_entry', 'factor_version', 'source_document', 'emission_activity')),
    target_id         UUID NOT NULL,
    auditor_email     VARCHAR(254) NOT NULL,
    auditor_firm      VARCHAR(200),
    comment           TEXT NOT NULL,
    severity          VARCHAR(20) DEFAULT 'info' CHECK (severity IN ('info', 'minor', 'major', 'critical')),
    finding_type      VARCHAR(50) DEFAULT 'observation' CHECK (finding_type IN ('observation', 'recommendation', 'non_conformance', 'opportunity_for_improvement', 'question')),
    status            VARCHAR(20) DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'resolved', 'rejected')),
    created_at        TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at        TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Auditor Comment Log - tracks changes to comments
CREATE TABLE IF NOT EXISTS auditor_comment_log (
    log_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    comment_id        UUID NOT NULL REFERENCES auditor_comments(comment_id) ON DELETE CASCADE,
    target_type       VARCHAR(50) NOT NULL,
    target_id         UUID NOT NULL,
    auditor_email     VARCHAR(254) NOT NULL,
    action            VARCHAR(50) NOT NULL CHECK (action IN ('created', 'updated', 'acknowledged', 'resolved', 'rejected')),
    created_at        TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Auditor Access Tokens (if not exists)
CREATE TABLE IF NOT EXISTS auditor_access_tokens (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    token_hash        VARCHAR(64) UNIQUE NOT NULL,
    issued_by         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    auditor_email     VARCHAR(254) NOT NULL,
    auditor_firm      VARCHAR(200),
    package           VARCHAR(20) NOT NULL CHECK (package IN ('standard', 'brsr', 'full')),
    reporting_year    INTEGER NOT NULL CHECK (reporting_year BETWEEN 2000 AND 2100),
    expires_at        TIMESTAMP WITH TIME ZONE NOT NULL,
    revoked           BOOLEAN DEFAULT FALSE,
    revoked_at        TIMESTAMP WITH TIME ZONE,
    created_at        TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    last_used_at      TIMESTAMP WITH TIME ZONE,
    use_count         INTEGER DEFAULT 0,
    revoked_by        UUID REFERENCES users(id)
);

-- Auditor Signed Documents (if not exists - for verification cycles)
CREATE TABLE IF NOT EXISTS auditor_signed_documents (
    doc_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cycle_id          UUID NOT NULL,
    scope_id          UUID NOT NULL REFERENCES organizations(org_id) ON DELETE RESTRICT,
    year              INTEGER NOT NULL,
    filename          VARCHAR(255) NOT NULL,
    file_data         BYTEA NOT NULL,
    file_size         INTEGER NOT NULL,
    mime_type         VARCHAR(100) NOT NULL,
    sha256_hash       VARCHAR(64) NOT NULL,
    uploaded_by_ip    INET,
    seal_tx_hash      VARCHAR(66),
    seal_block_number BIGINT,
    anchored_at       TIMESTAMP WITH TIME ZONE,
    created_at        TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at        TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for auditor_comments
CREATE INDEX IF NOT EXISTS idx_auditor_comments_target ON auditor_comments(target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_auditor_comments_auditor ON auditor_comments(auditor_email);
CREATE INDEX IF NOT EXISTS idx_auditor_comments_status ON auditor_comments(status);
CREATE INDEX IF NOT EXISTS idx_auditor_comments_severity ON auditor_comments(severity);
CREATE INDEX IF NOT EXISTS idx_auditor_comment_log_comment ON auditor_comment_log(comment_id);
CREATE INDEX IF NOT EXISTS idx_auditor_comment_log_target ON auditor_comment_log(target_type, target_id);

-- Indexes for auditor_access_tokens
CREATE INDEX IF NOT EXISTS idx_auditor_tokens_issued_by ON auditor_access_tokens(issued_by);
CREATE INDEX IF NOT EXISTS idx_auditor_tokens_email ON auditor_access_tokens(auditor_email);
CREATE INDEX IF NOT EXISTS idx_auditor_tokens_expires ON auditor_access_tokens(expires_at);
CREATE INDEX IF NOT EXISTS idx_auditor_tokens_revoked ON auditor_access_tokens(revoked);

-- Indexes for auditor_signed_documents
CREATE INDEX IF NOT EXISTS idx_auditor_docs_cycle ON auditor_signed_documents(cycle_id);
CREATE INDEX IF NOT EXISTS idx_auditor_docs_scope ON auditor_signed_documents(scope_id);
CREATE INDEX IF NOT EXISTS idx_auditor_docs_hash ON auditor_signed_documents(sha256_hash);

-- Triggers for updated_at
CREATE OR REPLACE FUNCTION update_auditor_comments_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_auditor_comments_updated_at ON auditor_comments;
CREATE TRIGGER trg_auditor_comments_updated_at
    BEFORE UPDATE ON auditor_comments
    FOR EACH ROW EXECUTE FUNCTION update_auditor_comments_updated_at();

-- Trigger to log comment changes
CREATE OR REPLACE FUNCTION log_auditor_comment_change()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO auditor_comment_log (comment_id, target_type, target_id, auditor_email, action)
        VALUES (NEW.comment_id, NEW.target_type, NEW.target_id, NEW.auditor_email, 'created');
    ELSIF TG_OP = 'UPDATE' THEN
        INSERT INTO auditor_comment_log (comment_id, target_type, target_id, auditor_email, action)
        VALUES (NEW.comment_id, NEW.target_type, NEW.target_id, NEW.auditor_email, 'updated');
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_log_auditor_comment_change ON auditor_comments;
CREATE TRIGGER trg_log_auditor_comment_change
    AFTER INSERT OR UPDATE ON auditor_comments
    FOR EACH ROW EXECUTE FUNCTION log_auditor_comment_change();

COMMIT;