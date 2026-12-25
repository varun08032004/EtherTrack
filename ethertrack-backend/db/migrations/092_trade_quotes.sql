-- Migration: Add trade_quotes table for storing settlement quotes
-- This enables proper quote-based settlement flow

BEGIN;

CREATE TABLE IF NOT EXISTS trade_quotes (
    quote_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    listing_id          UUID NOT NULL,
    buyer_id            UUID NOT NULL REFERENCES users(id),
    quantity            INTEGER NOT NULL,
    execution_price     NUMERIC(20, 2) NOT NULL,
    currency            VARCHAR(3) NOT NULL DEFAULT 'INR',
    buyer_gross         NUMERIC(20, 2) NOT NULL,
    buyer_fee           NUMERIC(20, 2) NOT NULL,
    buyer_tax           NUMERIC(20, 2) NOT NULL,
    buyer_total_debit   NUMERIC(20, 2) NOT NULL,
    seller_gross        NUMERIC(20, 2) NOT NULL,
    seller_fee          NUMERIC(20, 2) NOT NULL,
    seller_tax          NUMERIC(20, 2) NOT NULL,
    seller_net_credit   NUMERIC(20, 2) NOT NULL,
    platform_revenue    NUMERIC(20, 2) NOT NULL,
    platform_tax_liability NUMERIC(20, 2) NOT NULL,
    expires_at          TIMESTAMP NOT NULL,
    idempotency_key     VARCHAR(100) NOT NULL,
    payment_mode        VARCHAR(20) NOT NULL,
    created_at          TIMESTAMP DEFAULT NOW(),
    updated_at          TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_trade_quotes_buyer ON trade_quotes(buyer_id);
CREATE INDEX IF NOT EXISTS idx_trade_quotes_listing ON trade_quotes(listing_id);
CREATE INDEX IF NOT EXISTS idx_trade_quotes_expires ON trade_quotes(expires_at);

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_trade_quotes_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_trade_quotes_updated_at ON trade_quotes;
CREATE TRIGGER trg_trade_quotes_updated_at
    BEFORE UPDATE ON trade_quotes
    FOR EACH ROW EXECUTE FUNCTION update_trade_quotes_updated_at();

COMMIT;