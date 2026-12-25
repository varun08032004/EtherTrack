-- 20261211000000_retirements_table.sql
-- Create retirements table for carbon credit retirement records

CREATE TABLE IF NOT EXISTS retirements (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    retired_by              UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    wallet_address          VARCHAR(66),
    token_id                BIGINT,
    batch_id                UUID REFERENCES carbon_batches(id) ON DELETE SET NULL,
    amount                  NUMERIC(20, 6) NOT NULL DEFAULT 0,
    certificate_id          VARCHAR(100),
    cert_id                 VARCHAR(100),
    tx_hash                 VARCHAR(66),
    block_number            BIGINT,
    project_name            VARCHAR(300),
    project_type            VARCHAR(100),
    vintage_year            INTEGER,
    serial_number           VARCHAR(200),
    developer               VARCHAR(255),
    location                VARCHAR(255),
    country                 VARCHAR(100),
    standard                VARCHAR(50),
    beneficiary_name        VARCHAR(255),
    beneficiary_entity      VARCHAR(255),
    beneficiary_gstin       VARCHAR(50),
    retire_scope            VARCHAR(20) DEFAULT '1',
    corresponding_adjustment VARCHAR(50) DEFAULT 'none',
    reporting_standard      VARCHAR(50) DEFAULT 'GHG_PROTOCOL',
    purpose                 VARCHAR(50) DEFAULT 'voluntary_offset',
    icvcm_ccp_eligible      BOOLEAN DEFAULT FALSE,
    credit_type             VARCHAR(50) DEFAULT 'voluntary',
    is_public               BOOLEAN DEFAULT TRUE,
    retired_at              TIMESTAMP DEFAULT NOW(),
    created_at              TIMESTAMP DEFAULT NOW(),
    updated_at              TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_retirements_retired_by ON retirements(retired_by);
CREATE INDEX IF NOT EXISTS idx_retirements_token_id ON retirements(token_id);
CREATE INDEX IF NOT EXISTS idx_retirements_batch_id ON retirements(batch_id);
CREATE INDEX IF NOT EXISTS idx_retirements_cert_id ON retirements(cert_id);
CREATE INDEX IF NOT EXISTS idx_retirements_tx_hash ON retirements(tx_hash);
CREATE INDEX IF NOT EXISTS idx_retirements_retired_at ON retirements(retired_at DESC);
CREATE INDEX IF NOT EXISTS idx_retirements_serial_number ON retirements(serial_number);

-- Unique constraint on serial_number for duplicate prevention
CREATE UNIQUE INDEX IF NOT EXISTS uq_retirements_serial_number ON retirements(serial_number) WHERE serial_number IS NOT NULL;