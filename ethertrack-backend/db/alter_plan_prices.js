require('dotenv').config();
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

const sql = `
-- Add new columns
ALTER TABLE plan_prices ADD COLUMN IF NOT EXISTS annual_paise BIGINT NOT NULL DEFAULT 0;
ALTER TABLE plan_prices ADD COLUMN IF NOT EXISTS platform_fee_bps INT NOT NULL DEFAULT 0;

-- Migrate data from price_paise to annual_paise
UPDATE plan_prices SET annual_paise = price_paise WHERE annual_paise = 0 AND price_paise > 0;

-- Set default platform fees for existing rows
UPDATE plan_prices SET platform_fee_bps = CASE plan
  WHEN 'free' THEN 150
  WHEN 'starter' THEN 100
  WHEN 'growth' THEN 75
  WHEN 'corporate' THEN 50
  ELSE 0
END WHERE platform_fee_bps = 0;

-- Drop old column
ALTER TABLE plan_prices DROP COLUMN IF EXISTS price_paise;

-- Add comments
COMMENT ON TABLE plan_prices IS 'Dynamic pricing overrides from ERP (etpl_ops). Each tier has annual base price and platform fee in bps.';
COMMENT ON COLUMN plan_prices.annual_paise IS 'Annual base price in paise (INR * 100)';
COMMENT ON COLUMN plan_prices.platform_fee_bps IS 'Platform fee in basis points (100 = 1.00%)';

-- Insert default rows for any missing tiers
INSERT INTO plan_prices (plan, cycle, annual_paise, platform_fee_bps, updated_by, updated_from)
VALUES
  ('free', 'annual', 0, 150, 'system', 'migration'),
  ('starter', 'annual', 0, 100, 'system', 'migration'),
  ('growth', 'annual', 0, 75, 'system', 'migration'),
  ('corporate', 'annual', 0, 50, 'system', 'migration')
ON CONFLICT (plan, cycle) DO NOTHING;
`;

pool.query(sql).then(r => { console.log('Migration applied successfully!'); pool.end(); }).catch(e => { console.error('Error:', e.message); pool.end(); });