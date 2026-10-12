-- Migration: create plan_prices table for dynamic pricing with platform fees
-- Date: 2026-10-12
-- Description: Create plan_prices table with annual_paise and platform_fee_bps for all tiers

BEGIN;

-- Create plan_prices table for dynamic pricing with platform fees
CREATE TABLE IF NOT EXISTS plan_prices (
  plan VARCHAR(50) NOT NULL,
  cycle VARCHAR(20) NOT NULL DEFAULT 'annual',
  annual_paise BIGINT NOT NULL DEFAULT 0,
  platform_fee_bps INT NOT NULL DEFAULT 0,
  updated_by VARCHAR(255),
  updated_from VARCHAR(50) DEFAULT 'erp',
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  PRIMARY KEY (plan, cycle)
);

-- Add comment for documentation
COMMENT ON TABLE plan_prices IS 'Dynamic pricing overrides from ERP (etpl_ops). Each tier has annual base price and platform fee in bps.';
COMMENT ON COLUMN plan_prices.annual_paise IS 'Annual base price in paise (INR * 100)';
COMMENT ON COLUMN plan_prices.platform_fee_bps IS 'Platform fee in basis points (100 = 1.00%)';

-- Create index for lookups
CREATE INDEX IF NOT EXISTS idx_plan_prices_plan ON plan_prices(plan);

-- Insert default rows for all tiers (annual only, 0 base price, default platform fees)
INSERT INTO plan_prices (plan, cycle, annual_paise, platform_fee_bps, updated_by, updated_from)
VALUES
  ('free', 'annual', 0, 150, 'system', 'migration'),
  ('starter', 'annual', 0, 100, 'system', 'migration'),
  ('growth', 'annual', 0, 75, 'system', 'migration'),
  ('corporate', 'annual', 0, 50, 'system', 'migration')
ON CONFLICT (plan, cycle) DO NOTHING;

COMMIT;