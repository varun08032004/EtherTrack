-- Migration: Replace bps columns with percent columns
-- Date: 2026-10-13

BEGIN;

-- Add percent columns (5 decimal precision)
ALTER TABLE plan_prices 
  ADD COLUMN IF NOT EXISTS buyer_fee_percent  NUMERIC(10,5) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS seller_fee_percent NUMERIC(10,5) NOT NULL DEFAULT 0;

-- Migrate: bps -> percent (divide by 100)
UPDATE plan_prices SET 
  buyer_fee_percent  = buyer_fee_bps  / 100.0,
  seller_fee_percent = seller_fee_bps / 100.0;

-- Drop old columns IMMEDIATELY
ALTER TABLE plan_prices DROP COLUMN IF EXISTS buyer_fee_bps;
ALTER TABLE plan_prices DROP COLUMN IF EXISTS seller_fee_bps;

-- Comments
COMMENT ON COLUMN plan_prices.buyer_fee_percent  IS 'Platform fee from buyer in percent (1.00000 = 1%)';
COMMENT ON COLUMN plan_prices.seller_fee_percent IS 'Platform fee from seller in percent (1.00000 = 1%)';

COMMIT;