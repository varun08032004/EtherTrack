require('dotenv').config();
const { Pool } = require('pg');
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

const sql = `
ALTER TABLE plan_prices ADD COLUMN IF NOT EXISTS buyer_fee_bps INT NOT NULL DEFAULT 0;
ALTER TABLE plan_prices ADD COLUMN IF NOT EXISTS seller_fee_bps INT NOT NULL DEFAULT 0;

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

COMMENT ON COLUMN plan_prices.buyer_fee_bps IS 'Platform fee from buyer in basis points (100 = 1.00%)';
COMMENT ON COLUMN plan_prices.seller_fee_bps IS 'Platform fee from seller in basis points (100 = 1.00%)';
`;

pool.query(sql).then(r => { console.log('Migration applied successfully!'); pool.end(); }).catch(e => { console.error('Error:', e.message); pool.end(); });