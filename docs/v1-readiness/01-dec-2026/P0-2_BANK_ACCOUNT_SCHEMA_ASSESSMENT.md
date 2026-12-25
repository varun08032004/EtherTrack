# P0-2 Bank Account Schema Assessment

**Date:** 2026-12-02  
**Investigator:** Automated analysis of EtherTrack backend  

---

## Executive Summary

**The `user_bank_accounts` table does NOT exist in the database schema.** It was referenced in `routes/wallet.js` but never created via migration. Bank account information is stored in two existing tables:
1. `wallet_transactions` — per-transaction bank details
2. `seller_payouts` — seller payout bank details (table exists in migration 026 but may not be applied)

Credit submission **does not require** a bank account. It only requires KYC verification and plan limits.

---

## 1. Existing Wallet-Related Tables

### A. `wallet_transactions` (Primary bank detail storage)
```sql
-- From schema.sql lines 333-359
CREATE TABLE wallet_transactions (
  id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type                VARCHAR(10) NOT NULL,        -- 'credit' | 'debit'
  method              VARCHAR(20) NOT NULL,        -- 'upi', 'bank', 'inr', 'eth', 'system', 'razorpay'
  amount              NUMERIC(20, 2) NOT NULL,
  status              VARCHAR(20) DEFAULT 'pending',
  balance_before      NUMERIC(20, 2),
  balance_after       NUMERIC(20, 2),
  reference           VARCHAR(100) UNIQUE,
  razorpay_order_id   VARCHAR(100),
  razorpay_payment_id VARCHAR(100),
  razorpay_signature  VARCHAR(200),
  razorpay_payout_id  VARCHAR(100),
  gst_invoice_no      VARCHAR(100),
  bank_account_number VARCHAR(30),   -- Stored per-transaction
  bank_ifsc           VARCHAR(20),    -- Stored per-transaction
  bank_account_name   VARCHAR(100),   -- Stored per-transaction
  notes               TEXT,
  trade_id            UUID REFERENCES trades(id),
  trade_type          VARCHAR(20),
  idempotency_key     VARCHAR(100),
  created_at          TIMESTAMP DEFAULT NOW(),
  updated_at          TIMESTAMP DEFAULT NOW(),
  CONSTRAINT chk_wallet_tx_amount_positive CHECK (amount > 0)
);
```
**Indexes:** `idx_wallet_tx_user`, `idx_wallet_tx_status`, `idx_wallet_tx_reference`, `idx_wallet_tx_razorpay_order`, `idx_wallet_tx_razorpay_payment`, `idx_wallet_tx_razorpay_payout`, `idx_wallet_tx_trade`, `idx_wallet_tx_idempotency`

### B. `seller_payouts` (From migration 026_seller_onboarding.sql)
```sql
CREATE TABLE seller_payouts (
  payout_id             UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  seller_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  trade_id              UUID REFERENCES trades(id),
  order_id              UUID REFERENCES marketplace_orders(order_id),
  gross_amount_inr      NUMERIC(20,2) NOT NULL,
  fee_inr               NUMERIC(20,2) DEFAULT 0,
  tax_inr               NUMERIC(20,2) DEFAULT 0,
  net_amount_inr        NUMERIC(20,2) NOT NULL,
  bank_account_number   VARCHAR(30),      -- Payout destination
  bank_ifsc             VARCHAR(20),
  bank_name             VARCHAR(100),
  account_holder_name   VARCHAR(200),
  status                VARCHAR(20) DEFAULT 'PENDING',
  razorpay_payout_id    VARCHAR(100),
  processed_at          TIMESTAMP,
  failed_reason         TEXT,
  metadata              JSONB,
  created_at            TIMESTAMP DEFAULT NOW(),
  updated_at            TIMESTAMP DEFAULT NOW(),
  CONSTRAINT chk_amounts CHECK (gross_amount_inr >= 0 AND net_amount_inr >= 0)
);
```
**Note:** This table may not exist in local DB (migration 026 may not be applied). Verified via `seller_payouts` query returned no columns.

### C. `users` table (bank fields in main table)
```sql
-- From schema.sql (partial)
bank_account_number VARCHAR(30),   -- Legacy single account
bank_account_name   VARCHAR(100),
bank_ifsc           VARCHAR(20),
```
**Note:** These are legacy single-account fields in the `users` table.

---

## 2. All References to `user_bank_accounts`

| File | Line | Context |
|------|------|---------|
| `routes/wallet.js` | 1132 | `SELECT ... FROM user_bank_accounts WHERE user_id = $1` |
| `routes/wallet.js` | 1153 | `SELECT COUNT(*) FROM user_bank_accounts WHERE user_id = $1` |
| `routes/wallet.js` | 1162 | `INSERT INTO user_bank_accounts ...` |
| `routes/wallet.js` | 1190 | `UPDATE user_bank_accounts SET is_default = false WHERE user_id = $1` |
| `routes/wallet.js` | 1193 | `UPDATE user_bank_accounts SET is_default = true WHERE id = $1 AND user_id = $2` |
| `routes/wallet.js` | 1218 | `DELETE FROM user_bank_accounts WHERE id = $1 AND user_id = $2` |
| `routes/wallet.js` | 1229 | `UPDATE user_bank_accounts SET is_default = true WHERE id = ...` |
| `routes/wallet.js` | 1231 | `SELECT id FROM user_bank_accounts WHERE user_id = $1 ORDER BY created_at ASC LIMIT 1` |
| `services/dataExport.js` | 81 | `SELECT * FROM user_bank_accounts WHERE user_id = $1` |

**Total: 9 references** — all in wallet routes and data export.

---

## 3. Historical Backup Migrations

No migration creates `user_bank_accounts`. The only bank-related tables in migrations:
- `wallet_transactions` (schema.sql) — with per-transaction bank fields
- `seller_payouts` (migration 026_seller_onboarding.sql) — for payout destinations
- `users` table has legacy single-account fields

---

## 4. Bank Account Validation & Verification Logic

### Current validation in `routes/wallet.js`:
```javascript
// IFSC format validation (line 1149)
if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc.toUpperCase()))
  return res.status(400).json({ error: 'Invalid IFSC code format (e.g. HDFC0001234)' });

// Max 5 accounts per user (line 1157)
if (count >= 5)
  return res.status(400).json({ error: 'Maximum 5 bank accounts allowed' });

// Duplicate prevention (line 1178)
if (err.code === '23505')
  return res.status(409).json({ error: 'This bank account is already saved' });

// Default account management (lines 1185-1236)
-- Only one default per user enforced via transaction
```

### Verification flow:
1. User adds bank account → stored in `user_bank_accounts` (if table existed)
2. First account auto-set as default
3. User can set any account as default
4. Deleting default promotes oldest remaining to default
5. Email notifications sent on add/remove

---

## 5. Why PortfolioService.submitCredit() Calls WalletService.getBankAccounts()

**IT DOESN'T.** 

The credit submission flow in `routes/portfolio.js` (lines 141-289):
1. `authenticate` middleware
2. `requireKYC` middleware — only checks `kyc_verified` or `kyc_status === 'verified'`
3. `assetActionLimiter` rate limiter
4. `checkPlanLimit` — counts carbon batches by user, checks subscription plan
4. Duplicate serial check
5. Project creation/lookup
6. `carbon_batches` INSERT

**No bank account check occurs.** The 500 error in tests is due to mock pool returning empty rows for INSERT, not a missing bank account.

---

## 6. Is Bank Account Mandatory for Credit Submission?

**NO.** Business requirements:
- **Credit submission** = Register a carbon project → requires KYC + plan limits
- **Project verification** = Admin review → no bank account needed
- **Credit tokenisation** = Mint ERC-1155 → requires KYC + operator wallet
- **Listing for sale** = Create marketplace listing → requires KYC + token approval
- **Seller payout** = Withdraw INR → **requires bank account** (stored in `seller_payouts`)

---

## Recommendation: Do NOT create `user_bank_accounts` table

### Reasoning:
1. **No business requirement** for credit submission
2. **Duplicate storage** — bank details already in `wallet_transactions` and `seller_payouts`
3. **Security risk** — centralizing sensitive PII in one table increases breach impact
4. **Existing pattern** — per-transaction and per-payout storage is established

### If wallet routes need bank account management:
**Option A:** Use existing `wallet_transactions` for display (deduplicate by account number)
**Option B:** Create a view `user_bank_accounts_view` aggregating from `wallet_transactions`
**Option C:** Add `bank_accounts` JSONB column to `users` table for saved accounts

---

## Migration Design (If Required Later)

```sql
-- Forward-only migration for user_bank_accounts (if business requirement changes)
CREATE TABLE user_bank_accounts (
    id                  UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id             UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    account_name        VARCHAR(60) NOT NULL,
    account_number      VARCHAR(30) NOT NULL,
    ifsc                VARCHAR(20) NOT NULL,
    bank_name           VARCHAR(60) NOT NULL,
    is_default          BOOLEAN DEFAULT FALSE,
    is_verified         BOOLEAN DEFAULT FALSE,
    verification_attempts INTEGER DEFAULT 0,
    last_verification_attempt TIMESTAMPTZ,
    created_at          TIMESTAMPTZ DEFAULT NOW(),
    updated_at          TIMESTAMPTZ DEFAULT NOW(),
    
    CONSTRAINT chk_ifsc_format CHECK (ifsc ~ '^[A-Z]{4}0[A-Z0-9]{6}$'),
    CONSTRAINT uq_user_account UNIQUE (user_id, account_number, ifsc)
);

-- Indexes
CREATE INDEX idx_user_bank_accounts_user ON user_bank_accounts(user_id);
CREATE INDEX idx_user_bank_accounts_default ON user_bank_accounts(user_id, is_default) WHERE is_default = TRUE;

-- Row-level security
ALTER TABLE user_bank_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY user_bank_accounts_isolation ON user_bank_accounts
    USING (user_id = current_setting('app.current_user_id')::uuid);

-- Audit trigger
CREATE TRIGGER trg_user_bank_accounts_audit
    AFTER INSERT OR UPDATE OR DELETE ON user_bank_accounts
    FOR EACH ROW EXECUTE FUNCTION audit_trigger();
```

---

## Conclusion

**Do not create `user_bank_accounts` table.** The existing architecture stores bank details where they're used:
- Per-transaction in `wallet_transactions`
- Per-payout in `seller_payouts` (when migration 026 is applied)
- Legacy single-account in `users` table

Credit submission correctly requires only KYC + plan limits. Bank accounts are only needed at **seller payout** stage.