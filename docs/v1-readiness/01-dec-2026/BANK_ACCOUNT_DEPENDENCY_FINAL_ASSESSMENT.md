# Bank Account Dependency Final Assessment

**Date:** 2026-12-03

---

## Executive Summary

**Bank accounts are NOT required for credit submission (Workflow D).** They are only required for seller payouts (post-settlement). The current test failures are due to test infrastructure issues (pg mock), not actual business logic requirements.

---

## 1. Current Code Analysis

### Workflows Reading/Writing `user_bank_accounts`

| File | Method | Operation |
|------|--------|-----------|
| `routes/wallet.js` | `GET /bank-accounts` | SELECT |
| `routes/wallet.js` | `POST /bank-accounts` | INSERT |
| `routes/wallet.js` | `PUT /bank-accounts/:id/default` | UPDATE |
| `routes/wallet.js` | `DELETE /bank-accounts/:id` | DELETE |
| `services/dataExport.js` | `exportUserData()` | SELECT |

**No references in:**
- `routes/portfolio.js` (credit submission)
- `routes/portfolio.js` (project creation)
- `services/minter.js` (on-chain minting)
- `routes/marketplace.js` (listing/purchasing)

---

## 2. Business Logic Analysis

### Credit Submission (Workflow D - Tokenisation)
**File:** `routes/portfolio.js` → `POST /api/portfolio/submit-credit`

**Required:**
- KYC verified (`requireKYC` middleware)
- Plan limit check (`checkPlanLimit`)
- Valid project data
- Unique registry serial

**NOT Required:**
- Bank account
- Wallet binding
- Payout details

### Seller Payout (Post-Settlement)
**File:** `services/feeOperations.js` → `initiateSellerPayout()`

**Required:**
- `seller_payouts` table (has bank details columns)
- Default bank account (`is_primary = true`)

**File:** `services/feeOperations.js` line 72:
```sql
LEFT JOIN bank_accounts ba ON ba.user_id = u.id AND ba.is_default = TRUE
```

**Note:** References `bank_accounts` table (from migration 026), NOT `user_bank_accounts`.

---

## 3. Database Schema Analysis

### Existing Tables with Bank Details

| Table | Purpose | Status |
|-------|---------|--------|
| `users` | Legacy single account fields (`bank_account_number`, `bank_account_name`, `bank_ifsc`) | Exists |
| `seller_payouts` | Per-payout bank details (from migration 026) | Exists in migration |
| `wallet_transactions` | Per-transaction bank details | Exists |
| `user_bank_accounts` | Multi-account wallet storage | **MISSING** |

### Migration 026 (`026_seller_onboarding.sql`)
```sql
CREATE TABLE seller_payouts (
  bank_account_number VARCHAR(30),
  bank_ifsc VARCHAR(20),
  bank_name VARCHAR(100),
  account_holder_name VARCHAR(200),
  -- ...
);
```

**Note:** `seller_payouts` stores bank details per-payout, not per-user.

---

## 4. Assessment Conclusion

### Is `user_bank_accounts` Required for Credit Submission?
**NO.** Credit submission (Workflow D) only requires:
1. KYC verification ✅
2. Plan limits ✅
3. Project data ✅
4. Unique serial ✅

### Is `user_bank_accounts` Required for Seller Payout?
**YES** - but for payout (post-settlement), not for submission.

### Current Test Failures
The test failures are **NOT** due to missing `user_bank_accounts` table. They are caused by:
1. pg mock returning empty rows for `INSERT ... RETURNING`
2. Mock pool returning empty rows for SELECT queries

---

## 5. Recommendation

### Do NOT create `user_bank_accounts` migration for V1

**Rationale:**
1. Not required for credit submission (Workflow D)
2. Not required for tokenisation
3. Seller payouts use `seller_payouts` table (migration 026)
4. Legacy single-account fields exist in `users` table
4. Adding it would add unnecessary complexity for V1

### If Needed Later (Post-V1)
```sql
-- Future migration (Post-V1)
CREATE TABLE user_bank_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    bank_name VARCHAR(255) NOT NULL,
    account_number VARCHAR(50) NOT NULL,
    ifsc_code VARCHAR(20) NOT NULL,
    account_holder_name VARCHAR(255) NOT NULL,
    account_type VARCHAR(20) DEFAULT 'savings',
    is_primary BOOLEAN DEFAULT false,
    is_verified BOOLEAN DEFAULT false,
    verification_attempts INTEGER DEFAULT 0,
    last_verification_attempt TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    
    CONSTRAINT uq_user_primary UNIQUE (user_id, is_primary) 
        WHERE is_primary = true
);

CREATE INDEX idx_user_bank_accounts_user ON user_bank_accounts(user_id);
CREATE INDEX idx_user_bank_accounts_primary ON user_bank_accounts(user_id, is_primary) WHERE is_primary = true;
```

### Security Controls (If Implemented Later)
- AES-256 encryption for `account_number` at rest
- IFSC validation via NPCI API
- Audit logging for all CRUD operations
- Row-level security: `user_id = current_setting('app.current_user_id')::uuid`

---

## 5. Test Fixture Fix (Immediate)

**File:** `e2e-setup.js` - `createTestUser` should NOT require bank accounts

The test failures are due to pg mock, not missing bank accounts. Fix the pg mock (Task 1) and tests will pass.