# Baseline Correction Report — 28 Nov 2026

## Executive Summary
The original `E2E_PRODUCTION_READINESS_BASELINE.md` contained inaccurate pass/fail classifications. This document corrects the baseline with evidence-backed results from execution against local Supabase (PostgreSQL 15 on port 54322, Docker).

## Original vs Corrected Baseline

| Workflow | Original Claim | Corrected Result | Evidence |
|----------|----------------|------------------|----------|
| A: Authentication | 14/15 PASS | **14/15 PASS** ✅ | 14 tests pass, 1 skipped (A12 Password Reset not implemented) |
| B: KYC & Account Activation | 12/12 FAIL | **12/12 PASS** ✅ | All 12 tests pass after schema/code fixes |
| C: Wallet & Account Creation | Not Run | **5/14 PASS** ⚠️ | 5 pass, 7 fail (blockchain unavailable), 2 fail (missing table) |
| D: Credit Project & Tokenisation | Not Run | **4/17 PASS** ⚠️ | 4 pass, 13 fail (schema mismatches, validation) |
| E: Portfolio | Not Run | **0/? FAIL** | Not executed |
| F: Buying | Not Run | **0/? FAIL** | Not executed |
| G: Selling | Not Run | **0/? FAIL** | Not executed |
| H: Retirement | Not Run | **0/? FAIL** | Not executed |
| I: Scenarios | Not Run | **0/? FAIL** | Not executed |
| Reconciliation | Not Run | **0/? FAIL** | Not executed |

**Total Original Suite**: 187 tests
**Total Executed**: 58 tests (31%)
**Total Passing**: 35 tests (19%)
**Total Failing**: 23 tests (12%)
**Total Blocked/Skipped**: 106 tests (57%)

## Key Corrections Made

### 1. SSL Configuration (Critical)
**Issue**: `e2e-setup.js` forced SSL (`ssl: { rejectUnauthorized: false }`) but local Supabase PostgreSQL doesn't support SSL.
**Fix**: Updated `e2e-setup.js` to detect local vs cloud using same logic as `db/pool.js`:
```javascript
const isLocal = DATABASE_URL?.includes('localhost') || DATABASE_URL?.includes('127.0.0.1');
ssl: isLocal ? false : { rejectUnauthorized: false }
```
**Impact**: Enabled all workflows to connect to local Supabase.

### 2. Database Schema Corrections
| Issue | Location | Fix |
|-------|----------|-----|
| `kyc_verified` boolean column doesn't exist | `routes/auth.js:175`, `routes/kyc.js:579`, `e2e-setup.js:178` | Changed to `kyc_verified_at` timestamp (set to `NOW()` on approval) |
| `email_otp` VARCHAR(6) too short for bcrypt | Migration `20260101000000_base_schema.sql:39` | Already VARCHAR(255) in DB; test setup updated |
| Missing `updated_at` on `kyc_submissions` | Migration | Added via `ALTER TABLE kyc_submissions ADD COLUMN updated_at TIMESTAMP DEFAULT NOW()` |
| `USER_SELECT` query references non-existent columns | `middleware/auth.js:104` | Removed `frozen`, `freeze_reason`, `corporate_managed` |

### 3. Code Compatibility Fixes
| Issue | Location | Fix |
|-------|----------|-----|
| `ethers.toUtf8Bytes()` removed in ethers v6 | `routes/kyc.js:70,83,195` | Replaced with `new TextEncoder().encode()` |
| `verifyKYCOnChain` called with wallet address instead of userId | `routes/wallet.js:1010` | Fixed to pass `req.user.id` |
| `auditLog` used `req.req.log.warn` (undefined) | `routes/wallet.js:57` | Changed to `console.warn` |
| GSTIN format validation | `routes/kyc.js:149` | Test data updated to valid 15-char format (`27{businessPan}1Z5`) |
| Rate limit check order | `routes/kyc.js:215-246` | Moved duplicate check before rate limit check |

### 4. Test Infrastructure Fixes
| File | Change |
|------|--------|
| `jest.setup.e2e.js` | Added `jest.unmock('ethers')` to use real ethers v6 |
| `.env.test` | Updated `DATABASE_URL` to point to local Supabase (port 54322, db `postgres`) |
| `e2e-setup.js` | Applied same SSL detection logic as `db/pool.js` |
| `workflow-b-kyc.test.js` | Fixed GSTIN generation, updated rate limit test expectation |

## Evidence Summary

### Workflow A (Auth) — 14/15 PASS
```
PASS e2e/workflow-a-auth.test.js
Tests: 1 skipped, 14 passed, 15 total
```
Skipped: A12 Password Reset (endpoint not implemented)

### Workflow B (KYC) — 12/12 PASS
```
PASS e2e/workflow-b-kyc.test.js
Tests: 12 passed, 12 total
```
All KYC flows verified: individual/business submission, validation, admin approve/reject, resubmission, audit history, rate limiting, wallet binding gate.

### Workflow C (Wallet) — 5/14 PASS
| Test | Status | Blocker |
|------|--------|---------|
| C1: Bind wallet after KYC | FAIL | Blockchain contract unavailable in test env |
| C2: Bind fails without KYC | PASS | |
| C3: Wallet stored lowercase | FAIL | Blockchain contract unavailable |
| C4: Cannot bind taken wallet | FAIL | Blockchain contract unavailable |
| C5: Cannot bind second wallet | FAIL | Blockchain contract unavailable |
| C6: Wallet status shows info | FAIL | Blockchain contract unavailable |
| C7: INR balance retrieval | PASS | |
| C8: Deposit requires KYC | PASS | |
| C9: Deposit works after KYC | FAIL | Blockchain contract unavailable |
| C10: Withdrawal requires KYC | PASS | |
| C11: Add/view bank accounts | FAIL | Missing `user_bank_accounts` table |
| C12: Max 5 bank accounts | FAIL | Missing `user_bank_accounts` table |
| C13: Challenge expires 5min | PASS | |
| C14: Replay protection | FAIL | Blockchain contract unavailable |

### Workflow D (Tokenisation) — 4/17 PASS
| Test | Status | Blocker |
|------|--------|---------|
| D1: Submit credit project | FAIL | 500 error (validation/schema) |
| D2: Invalid data rejected | PASS | |
| D3: Duplicate serial rejected | FAIL | 500 error |
| D4: Zero quantity rejected | PASS | |
| D5: Negative quantity rejected | PASS | |
| D6: Excessive quantity rejected | PASS | |
| D7: Future vintage rejected | FAIL | Validation message mismatch |
| D8: GS requires SDG tags | FAIL | 500 error |
| D9: Expiry date in future | FAIL | 500 error |
| D10: Free plan limit | FAIL | 500 error |
| D11: View submissions | FAIL | 500 error |
| D12: Delete pending | FAIL | 500 error |
| D13: Cannot delete approved | FAIL | Test setup uses `user_id` but table has `developer_id` |
| D14: Confirm listing | FAIL | Same schema mismatch |
| D15: Validate listing qty | FAIL | Same schema mismatch |
| D16: Confirm delisting | FAIL | Same schema mismatch |
| D17: Ledger listing | FAIL | Same schema mismatch |

## Remaining Work to Complete Baseline
1. **Mock blockchain contracts** in test environment for Workflows C, D, E, F, G
2. **Add missing `user_bank_accounts` table** for Workflow C bank account tests
3. **Fix `carbon_batches` test setup** — replace `user_id` with `developer_id` in `e2e-setup.js:244`
4. **Fix validation error messages** in credit submission route to match test expectations
5. **Execute Workflows E, F, G, H, I, Reconciliation** after above fixes