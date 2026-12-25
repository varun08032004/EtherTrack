-- Migration: Create credit_reservations table for tracking inventory reservations
-- This table tracks all credit reservations across custody types with expiry and status

BEGIN;

CREATE TABLE credit_reservations (
  reservation_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id              UUID NOT NULL REFERENCES users(id),
  asset_id              VARCHAR(50) NOT NULL,  -- token_id or batch_id
  custody_type          VARCHAR(20) NOT NULL CHECK (custody_type IN ('ledger', 'onchain')),
  quantity              BIGINT NOT NULL,
  reference_type        VARCHAR(20) NOT NULL CHECK (reference_type IN ('listing', 'trade')),
  reference_id          UUID NOT NULL,
  status                VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'released', 'committed', 'expired')),
  created_at            TIMESTAMP DEFAULT NOW(),
  expires_at            TIMESTAMP,
  released_at           TIMESTAMP,
  committed_at          TIMESTAMP,
  updated_at            TIMESTAMP DEFAULT NOW(),
  
  CONSTRAINT chk_quantity_positive CHECK (quantity > 0)
);

-- Ensure a user can't have duplicate active reservations for same reference
CREATE UNIQUE INDEX idx_credit_reservations_unique_active
  ON credit_reservations (owner_id, asset_id, custody_type, reference_type, reference_id)
  WHERE status = 'active';

CREATE INDEX idx_credit_reservations_owner ON credit_reservations(owner_id);
CREATE INDEX idx_credit_reservations_asset ON credit_reservations(asset_id);
CREATE INDEX idx_credit_reservations_reference ON credit_reservations(reference_type, reference_id);
CREATE INDEX idx_credit_reservations_status ON credit_reservations(status) WHERE status = 'active';
CREATE INDEX idx_credit_reservations_expires ON credit_reservations(expires_at) WHERE expires_at IS NOT NULL;

-- Trigger for updated_at (assuming update_updated_at function exists)
DROP TRIGGER IF EXISTS trg_credit_reservations_updated_at ON credit_reservations;
CREATE TRIGGER trg_credit_reservations_updated_at
  BEFORE UPDATE ON credit_reservations
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Function to expire old reservations
CREATE OR REPLACE FUNCTION expire_credit_reservations()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'active' AND NEW.expires_at IS NOT NULL AND NEW.expires_at <= NOW() THEN
    NEW.status := 'expired';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_credit_reservations_expire ON credit_reservations;
CREATE TRIGGER trg_credit_reservations_expire
  BEFORE INSERT OR UPDATE ON credit_reservations
  FOR EACH ROW EXECUTE FUNCTION expire_credit_reservations();

COMMIT;