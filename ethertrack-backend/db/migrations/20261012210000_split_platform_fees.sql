-- Migration: Add separate buyer/seller platform fee columns to plan_prices
-- Date: 2026-10-12
-- Description: Replace single platform_fee_bps with separate buyer_fee_bps and seller_fee_bps

BEGIN;

-- Add new columns
ALTER TABLE plan_prices ADD COLUMN IF NOT EXISTS buyer_fee_bps INT NOT NULL DEFAULT 0;
ALTER TABLE plan_prices ADD COLUMN IF NOT EXISTS seller_fee_bps INT NOT NULL DEFAULT 0;

-- Migrate existing platform_fee_bps to buyer/seller columns based on tier rules
UPDATE plan_prices SET 
  buyer_fee_bps = CASE plan
    WHEN 'free' THEN 200
    WHEN 'starter' THEN 100
    WHEN 'growth' THEN 75
    WHEN 'corporate' THEN 50
    ELSE 150
  END,
  seller_fee_bps = CASE plan
    WHEN 'free' THEN 0
    WHEN 'starter' THEN 100
    WHEN 'growth' THEN 75
    WHEN 'corporate' THEN 50
    ELSE 0
  END
WHERE buyer_fee_bps = 0 OR seller_fee_bps = 0;

-- Add comments
COMMENT ON COLUMN plan_prices.buyer_fee_bps IS 'Platform fee from buyer in basis points (100 = 1.00%)';
COMMENT ON COLUMN plan_prices.seller_fee_bps IS 'Platform fee from seller in basis points (100 = 1.00%)';

-- Drop old column (optional - keep for backward compat during transition)
-- ALTER TABLE plan_prices DROP COLUMN IF EXISTS platform_fee_bps;

COMMIT;