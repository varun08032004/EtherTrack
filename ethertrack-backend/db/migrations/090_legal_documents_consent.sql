-- ═══════════════════════════════════════════════════════════════
-- EtherTrack — Legal Documents, Versioning & Consent Management
-- ═══════════════════════════════════════════════════════════════

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
-- uuid-ossp is optional; we use gen_random_uuid() from pgcrypto instead

-- ═══════════════════════════════════════════════════════════════
-- ENUMS
-- ═══════════════════════════════════════════════════════════════

CREATE TYPE legal_document_id AS ENUM (
    'terms_of_service',
    'privacy_policy',
    'disclaimer'
);

CREATE TYPE legal_document_status AS ENUM (
    'draft',
    'published',
    'retired'
);

CREATE TYPE acceptance_event_type AS ENUM (
    'accepted',           -- For Terms of Service and Disclaimer
    'acknowledged',       -- For Privacy Policy
    'migrated',           -- For legacy users with historical evidence
    'legacy_unknown'      -- For legacy users without reliable evidence
);

CREATE TYPE consent_status AS ENUM (
    'granted',
    'withdrawn',
    'pending'
);

CREATE TYPE consent_purpose AS ENUM (
    'analytics'
);

CREATE TYPE document_change_classification AS ENUM (
    'editorial',          -- Spelling, formatting, non-substantive corrections
    'material',           -- Changes to obligations, rights, fees, processing purposes, data sharing, liability
    'requires_legal_review' -- Changes where notification/acceptance treatment cannot be determined
);

-- ═══════════════════════════════════════════════════════════════
-- LEGAL DOCUMENT VERSIONS
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE legal_document_versions (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id             legal_document_id NOT NULL,
    version                 VARCHAR(50) NOT NULL,           -- e.g., "2026-10-15", "2026-11-01-v2"
    content_hash            CHAR(64) NOT NULL,              -- SHA-256 of full content
    content                 TEXT NOT NULL,                  -- Full document content (Markdown)
    source_revision         VARCHAR(100),                   -- Git commit hash or deployment ID
    publication_status      legal_document_status DEFAULT 'draft',
    effective_at            TIMESTAMP,                      -- When this version becomes effective
    published_at            TIMESTAMP,                      -- When this version was published
    created_at              TIMESTAMP DEFAULT NOW(),
    retired_at              TIMESTAMP,
    change_classification   document_change_classification,
    requires_reacceptance   BOOLEAN DEFAULT FALSE,
    change_summary          TEXT,                           -- Human-readable summary of changes
    reviewed_by             UUID REFERENCES users(id),      -- Admin who reviewed
    reviewed_at             TIMESTAMP,
    CONSTRAINT uq_legal_doc_version UNIQUE (document_id, version)
);

CREATE INDEX idx_legal_doc_versions_doc_id ON legal_document_versions(document_id);
CREATE INDEX idx_legal_doc_versions_status ON legal_document_versions(publication_status);
CREATE INDEX idx_legal_doc_versions_effective ON legal_document_versions(effective_at);
CREATE INDEX idx_legal_doc_versions_hash ON legal_document_versions(content_hash);

-- ═══════════════════════════════════════════════════════════════
-- USER LEGAL ACCEPTANCE RECORDS
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE user_legal_acceptances (
id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id                 UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    document_id             legal_document_id NOT NULL,
    document_version_id     UUID NOT NULL REFERENCES legal_document_versions(id),
    content_hash            CHAR(64) NOT NULL,              -- Hash at time of acceptance
    event_type              acceptance_event_type NOT NULL,
    accepted_at             TIMESTAMP DEFAULT NOW(),
    source_context          VARCHAR(50) DEFAULT 'signup',   -- 'signup', 'profile', 'reconsent', 'migration'
    ip_address              VARCHAR(45),
    user_agent              TEXT,
    is_current              BOOLEAN DEFAULT TRUE,           -- For quick lookup of latest acceptance
    created_at              TIMESTAMP DEFAULT NOW(),
    CONSTRAINT uq_user_doc_version UNIQUE (user_id, document_version_id)
);

CREATE INDEX idx_user_legal_acceptances_user ON user_legal_acceptances(user_id);
CREATE INDEX idx_user_legal_acceptances_doc ON user_legal_acceptances(document_id);
CREATE INDEX idx_user_legal_acceptances_version ON user_legal_acceptances(document_version_id);
CREATE INDEX idx_user_legal_acceptances_current ON user_legal_acceptances(user_id, document_id) WHERE is_current = TRUE;
CREATE INDEX idx_user_legal_acceptances_accepted ON user_legal_acceptances(accepted_at);

-- ═══════════════════════════════════════════════════════════════
-- USER CONSENT RECORDS (for optional processing like analytics)
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE user_consents (
id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id                 UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    purpose                 consent_purpose NOT NULL,
    status                  consent_status NOT NULL DEFAULT 'pending',
    consent_policy_version  VARCHAR(50),                    -- Version of consent policy at time of decision
    decided_at              TIMESTAMP DEFAULT NOW(),
    withdrawn_at            TIMESTAMP,
    source_context          VARCHAR(50) DEFAULT 'cookie_banner', -- 'cookie_banner', 'profile', 'api'
    ip_address              VARCHAR(45),
    user_agent              TEXT,
    created_at              TIMESTAMP DEFAULT NOW(),
    CONSTRAINT uq_user_consent_purpose UNIQUE (user_id, purpose)
);

CREATE INDEX idx_user_consents_user ON user_consents(user_id);
CREATE INDEX idx_user_consents_purpose ON user_consents(purpose);
CREATE INDEX idx_user_consents_status ON user_consents(status);

-- ═══════════════════════════════════════════════════════════════
-- CONSENT AUDIT LOG
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE consent_audit_log (
id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id                 UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    purpose                 consent_purpose NOT NULL,
    previous_status         consent_status,
    new_status              consent_status NOT NULL,
    changed_at              TIMESTAMP DEFAULT NOW(),
    source_context          VARCHAR(50),
    ip_address              VARCHAR(45),
    user_agent              TEXT,
    metadata                JSONB DEFAULT '{}'
);

CREATE INDEX idx_consent_audit_user ON consent_audit_log(user_id);
CREATE INDEX idx_consent_audit_purpose ON consent_audit_log(purpose);
CREATE INDEX idx_consent_audit_changed ON consent_audit_log(changed_at);

-- ═══════════════════════════════════════════════════════════════
-- LEGAL DOCUMENT PUBLICATION & NOTIFICATION TRACKING
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE legal_document_notifications (
id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_version_id     UUID NOT NULL REFERENCES legal_document_versions(id),
    notification_type       VARCHAR(50) NOT NULL,           -- 'reacceptance_required', 'material_change_notice', 'editorial_notice'
    recipient_user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    sent_at                 TIMESTAMP,
    send_status             VARCHAR(20) DEFAULT 'pending',  -- 'pending', 'sent', 'failed', 'skipped'
    email_message_id        VARCHAR(255),
    retry_count             INTEGER DEFAULT 0,
    last_error              TEXT,
    idempotency_key         VARCHAR(100) NOT NULL,
    created_at              TIMESTAMP DEFAULT NOW(),
    CONSTRAINT uq_legal_notif_idempotency UNIQUE (idempotency_key)
);

CREATE INDEX idx_legal_notifs_version ON legal_document_notifications(document_version_id);
CREATE INDEX idx_legal_notifs_user ON legal_document_notifications(recipient_user_id);
CREATE INDEX idx_legal_notifs_status ON legal_document_notifications(send_status);
CREATE INDEX idx_legal_notifs_idempotency ON legal_document_notifications(idempotency_key);

-- ═══════════════════════════════════════════════════════════════
-- TRIGGERS — auto update updated_at (not needed for immutable tables)
-- ═══════════════════════════════════════════════════════════════

-- Trigger to maintain is_current flag on user_legal_acceptances
CREATE OR REPLACE FUNCTION maintain_current_acceptance_flag()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.is_current THEN
        UPDATE user_legal_acceptances
        SET is_current = FALSE
        WHERE user_id = NEW.user_id
          AND document_id = NEW.document_id
          AND id != NEW.id;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_maintain_current_acceptance
    BEFORE INSERT ON user_legal_acceptances
    FOR EACH ROW EXECUTE FUNCTION maintain_current_acceptance_flag();

-- Trigger to log consent changes
CREATE OR REPLACE FUNCTION log_consent_change()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO consent_audit_log (user_id, purpose, previous_status, new_status, source_context, ip_address, user_agent)
        VALUES (NEW.user_id, NEW.purpose, NULL, NEW.status, NEW.source_context, NULL, NULL);
    ELSIF TG_OP = 'UPDATE' AND OLD.status != NEW.status THEN
        INSERT INTO consent_audit_log (user_id, purpose, previous_status, new_status, source_context, ip_address, user_agent)
        VALUES (NEW.user_id, NEW.purpose, OLD.status, NEW.status, NEW.source_context, NULL, NULL);
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_log_consent_change
    AFTER INSERT OR UPDATE ON user_consents
    FOR EACH ROW EXECUTE FUNCTION log_consent_change();

-- ═══════════════════════════════════════════════════════════════
-- INITIAL LEGAL DOCUMENT VERSIONS
-- ═══════════════════════════════════════════════════════════════

-- Insert initial versions (content will be populated via application on first run)
-- These are placeholders; the application will populate actual content from root Markdown files
INSERT INTO legal_document_versions (document_id, version, content_hash, content, publication_status, effective_at, published_at, change_classification, requires_reacceptance, change_summary)
VALUES
    ('terms_of_service', '2026-10-15', '', '', 'draft', '2026-10-15 00:00:00', NULL, 'editorial', FALSE, 'Initial version from root Markdown file'),
    ('privacy_policy', '2026-10-15', '', '', 'draft', '2026-10-15 00:00:00', NULL, 'editorial', FALSE, 'Initial version from root Markdown file'),
    ('disclaimer', '2026-10-15', '', '', 'draft', '2026-10-15 00:00:00', NULL, 'editorial', FALSE, 'Initial version from root Markdown file')
ON CONFLICT (document_id, version) DO NOTHING;

-- ═══════════════════════════════════════════════════════════════
-- MIGRATION HELPER: Add columns to users table for legal compliance tracking
-- ═══════════════════════════════════════════════════════════════

ALTER TABLE users
ADD COLUMN IF NOT EXISTS legal_compliance_status VARCHAR(50) DEFAULT 'pending',
ADD COLUMN IF NOT EXISTS tos_accepted_version UUID REFERENCES legal_document_versions(id),
ADD COLUMN IF NOT EXISTS privacy_acknowledged_version UUID REFERENCES legal_document_versions(id),
ADD COLUMN IF NOT EXISTS disclaimer_accepted_version UUID REFERENCES legal_document_versions(id),
ADD COLUMN IF NOT EXISTS last_legal_review_at TIMESTAMP;

-- Index for compliance status queries
CREATE INDEX IF NOT EXISTS idx_users_legal_compliance ON users(legal_compliance_status);