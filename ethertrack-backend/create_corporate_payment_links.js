const { Pool } = require('pg');

const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL, 
  ssl: { rejectUnauthorized: false }, 
  max: 1 
});

async function createTable() {
  try {
    await pool.query(`
CREATE TABLE IF NOT EXISTS corporate_payment_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_link_id TEXT UNIQUE NOT NULL,
    payment_link_url TEXT NOT NULL,
    plan_name TEXT NOT NULL,
    company_name TEXT NOT NULL,
    amount_paise BIGINT NOT NULL,
    cycle TEXT NOT NULL,
    customer_email TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    customer_phone TEXT,
    notes TEXT,
    expires_at TIMESTAMPTZ NOT NULL,
    created_by UUID NOT NULL REFERENCES users(id),
    status TEXT NOT NULL DEFAULT 'pending',
    paid_at TIMESTAMPTZ,
    razorpay_payment_id TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
`);
    console.log('Table created successfully!');
  } catch (e) {
    console.error('Error:', e.message);
  }
  await pool.end();
}

createTable().catch(console.error);