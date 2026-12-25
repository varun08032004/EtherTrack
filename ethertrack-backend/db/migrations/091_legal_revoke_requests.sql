-- ═══════════════════════════════════════════════════════════════
-- EtherTrack — Legal Revoke Requests Table
-- ════════════════════════════════════════════════════════════════

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ═══════════════════════════════════════════════════════════════
-- LEGAL REVOKE REQUESTS
-- ═══════════════════════════════════════════════════════════════

CREATE TABLE legal_revoke_requests (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id                 UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    document_id             legal_document_id NOT NULL,
    document_version_id     UUID NOT NULL REFERENCES legal_document_versions(id),
    reason                  TEXT NOT NULL,
    status                  VARCHAR(20) DEFAULT 'pending',  -- 'pending', 'approved', 'rejected'
    requested_at            TIMESTAMP DEFAULT NOW(),
    reviewed_at             TIMESTAMP,
    reviewed_by             UUID REFERENCES users(id),
    admin_notes             TEXT,
    created_at              TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_legal_revoke_requests_user ON legal_revoke_requests(user_id);
CREATE INDEX idx_legal_revoke_requests_document ON legal_revoke_requests(document_id);
CREATE INDEX idx_legal_revoke_requests_status ON legal_revoke_requests(status);
CREATE INDEX idx_legal_revoke_requests_requested ON legal_revoke_requests(requested_at);

-- Trigger to update user's legal compliance status when revoke request is approved
-- This is handled in the application layer via the approve endpoint

-- Add comment for documentation
COMMENT ON TABLE legal_revoke_requests IS 'Stores user requests to revoke legal document acceptances, pending admin review';
COMMENT ON COLUMN legal_revoke_requests.status IS 'pending, approved, or rejected';
COMMENT ON COLUMN legal_revoke_requests.reason IS 'User-provided reason for requesting revocation';
COMMENT ON COLUMN legal_revoke_requests.admin_notes IS 'Optional notes from admin during review';