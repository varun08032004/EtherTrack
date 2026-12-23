-- Corporate Payment Links for custom enterprise subscriptions
-- Created: 2026-12-23

CREATE TABLE IF NOT EXISTS corporate_payment_links (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    payment_link_id TEXT UNIQUE NOT NULL,          -- Razorpay payment link ID (plink_...)
    payment_link_url TEXT NOT NULL,                 -- Short URL (rzp.io/rzp/...)
    plan_name TEXT NOT NULL,
    company_name TEXT NOT NULL,
    amount_paise BIGINT NOT NULL,
    cycle TEXT NOT NULL,                            -- monthly, annual, custom
    customer_email TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    customer_phone TEXT,
    notes TEXT,
    expires_at TIMESTAMPTZ NOT NULL,
    created_by UUID NOT NULL REFERENCES users(id),
    status TEXT NOT NULL DEFAULT 'pending',         -- pending, paid, expired, cancelled
    paid_at TIMESTAMPTZ,
    razorpay_payment_id TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_corporate_payment_links_status ON corporate_payment_links(status);
CREATE INDEX idx_corporate_payment_links_customer_email ON corporate_payment_links(customer_email);
CREATE INDEX idx_corporate_payment_links_created_by ON corporate_payment_links(created_by);
CREATE INDEX idx_corporate_payment_links_expires_at ON corporate_payment_links(expires_at);

-- Trigger to update updated_at
CREATE TRIGGER update_corporate_payment_links_updated_at
    BEFORE UPDATE ON corporate_payment_links
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();