-- 095_user_bank_accounts.sql
-- Add user bank accounts table for wallet funding/withdrawal

CREATE TABLE IF NOT EXISTS user_bank_accounts (
    id                      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id                 UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    account_name            VARCHAR(255) NOT NULL,
    bank_name               VARCHAR(255) NOT NULL,
    account_number          VARCHAR(50) NOT NULL,
    ifsc                    VARCHAR(11) NOT NULL,
    account_type            VARCHAR(20) NOT NULL DEFAULT 'savings' CHECK (account_type IN ('savings', 'current')),
    is_default              BOOLEAN DEFAULT false,
    is_verified             BOOLEAN DEFAULT false,
    verified_at             TIMESTAMP,
    verified_by             UUID REFERENCES users(id),
    created_at              TIMESTAMP DEFAULT NOW(),
    updated_at              TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_bank_accounts_user ON user_bank_accounts(user_id);
CREATE INDEX IF NOT EXISTS idx_user_bank_accounts_default ON user_bank_accounts(user_id, is_default) WHERE is_default = TRUE;

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_user_bank_accounts_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_user_bank_accounts_updated_at ON user_bank_accounts;
CREATE TRIGGER trg_user_bank_accounts_updated_at
BEFORE UPDATE ON user_bank_accounts
FOR EACH ROW EXECUTE FUNCTION update_user_bank_accounts_updated_at();