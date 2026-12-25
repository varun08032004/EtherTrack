# Critical Defect Register — 28 Nov 2026

## Defect Classification
- **P0 (Blocker)**: Prevents entire workflow from executing
- **P1 (Critical)**: Core functionality broken, no workaround
- **P2 (Major)**: Functionality degraded, workaround exists
- **P3 (Minor)**: Cosmetic or non-blocking issue

---

## P0 — Blockers (Must Fix Before Any Phase Completion)

| ID | Title | Workflow | Test(s) Affected | Root Cause | Fix Status |
|----|-------|----------|------------------|------------|------------|
| DEF-001 | SSL connection forced for local PostgreSQL | All (C, D, E, F, G, H, I) | All tests in Workflows C–I | `e2e-setup.js` hardcoded `ssl: { rejectUnauthorized: false }` | ✅ FIXED in `e2e-setup.js` |
| DEF-002 | Sepolia contracts unavailable in test env | C, D, E, F, G | C1, C3–C6, C9, C14, D1, D3, D8–D12 | No mock contracts; real Sepolia required | 🔴 OPEN — Need mock contracts or Anvil fork |
| DEF-003 | Missing `user_bank_accounts` table | C | C11, C12 | Table never created in migrations | 🔴 OPEN — Migration needed |
| DEF-004 | `carbon_batches` test setup uses wrong column | D | D13–D17 | `e2e-setup.js:244` uses `user_id` but schema has `developer_id` | 🔴 OPEN — Fix test setup |
| DEF-005 | Credit submission returns 500 | D | D1, D3, D8, D9, D10, D11, D12 | Validation/schema mismatch in credit route | 🔴 OPEN — Debug needed |

---

## P1 — Critical (Core Functionality Broken)

| ID | Title | Workflow | Test(s) Affected | Root Cause | Fix Status |
|----|-------|----------|------------------|------------|------------|
| DEF-006 | `kyc_verified` boolean column doesn't exist | A, B, C, D | A15, B7, B8, C1, C6, C9 | Schema uses `kyc_verified_at` timestamp | ✅ FIXED in routes & tests |
| DEF-007 | `ethers.toUtf8Bytes()` removed in ethers v6 | B, C, D | B1–B12, C1, C3–C6, D1, D13–D17 | ethers v6 uses `TextEncoder().encode()` | ✅ FIXED in `routes/kyc.js`, `routes/wallet.js` |
| DEF-008 | `verifyKYCOnChain` called with wallet address | C | C1, C3, C9 | Passed `walletAddress` instead of `userId` | ✅ FIXED in `routes/wallet.js:1010` |
| DEF-009 | `auditLog` uses `req.req.log.warn` | C | C1, C3–C6, C9, C14 | Typo: `req.req` undefined | ✅ FIXED in `routes/wallet.js:57` |
| DEF-010 | GSTIN format validation too strict | B | B2 | Test data generated invalid 15-char GSTIN | ✅ FIXED test data format |
| DEF-011 | Rate limit check before duplicate check | B | B5, B9 | Order caused wrong error code (429 vs 400) | ✅ FIXED in `routes/kyc.js` |
| DEF-012 | `kyc_verified=TRUE` invalid for timestamp column | B | B7, B8 | Schema uses `kyc_verified_at` TIMESTAMP | ✅ FIXED in `routes/kyc.js:579` |
| DEF-013 | Validation message mismatch for vintage year | D | D7 | Test expects "Vintage year cannot be in the future" | 🔴 OPEN — Fix message or test |
| DEF-014 | Missing `updated_at` on `kyc_submissions` | B | B1–B12 | Trigger `trg_kyc_submissions_updated_at` failed | ✅ FIXED via `ALTER TABLE` |
| DEF-015 | `USER_SELECT` references non-existent columns | A, B, C | All auth/KYC tests | Query included `frozen`, `freeze_reason`, `corporate_managed` | ✅ FIXED in `middleware/auth.js` |

---

## P2 — Major (Functionality Degraded)

| ID | Title | Workflow | Test(s) Affected | Root Cause | Fix Status |
|----|-------|----------|------------------|------------|------------|
| DEF-016 | `email_otp` VARCHAR(6) too short for bcrypt | A | A1, A5, A8 | Migration defines VARCHAR(6) but code stores bcrypt hash | ✅ FIXED — DB already VARCHAR(255) |
| DEF-017 | Wallet bind route missing KYC check | C | C12 (passes but incomplete) | No gate before bind | ✅ FIXED — Added KYC check |
| DEF-018 | Password reset endpoint missing | A | A15 (skipped) | Not implemented | 🔴 OPEN — Not in scope for baseline |
| DEF-019 | Redis unavailable in test env | All | All tests (warning) | `createClient is not a function` | ✅ WORKAROUND — Code handles null Redis |
| DEF-020 | Firebase Admin mock incomplete | All | All tests (warning) | Mock doesn't implement all methods | ✅ WORKAROUND — Tests pass |

---

## P3 — Minor (Non-blocking)

| ID | Title | Workflow | Test(s) Affected | Root Cause | Fix Status |
|----|-------|----------|------------------|------------|------------|
| DEF-021 | Jest open handle warning (pool interval) | All | All test suites | `setInterval` in `db/pool.js:77` not cleared | 🔴 OPEN — Cosmetic |
| DEF-022 | Admin cleanup FK violation | A, B, C, D | All cleanup phases | `kyc_submissions_reviewed_by_fkey` | 🔴 OPEN — Cleanup order issue |
| DEF-023 | Test data leakage between suites | All | Intermittent | Cleanup not fully isolating | 🔴 OPEN — Needs unique prefixes |
| DEF-024 | `kyc_status` default 'pending' vs 'none' | B | B1–B12 | Test expected 'none', schema default 'pending' | ✅ FIXED — Test updated |

---

## Defects by Workflow

### Workflow A (Auth) — 15 Tests
| Defect | Severity | Status |
|--------|----------|--------|
| DEF-015 (USER_SELECT columns) | P0 | ✅ FIXED |
| DEF-016 (email_otp length) | P2 | ✅ FIXED |
| DEF-018 (password reset missing) | P2 | 🔴 OPEN |

**Net**: 14 PASS, 1 SKIPPED

### Workflow B (KYC) — 12 Tests
| Defect | Severity | Status |
|--------|----------|--------|
| DEF-001 (SSL) | P0 | ✅ FIXED |
| DEF-006 (kyc_verified column) | P0 | ✅ FIXED |
| DEF-007 (ethers.toUtf8Bytes) | P1 | ✅ FIXED |
| DEF-010 (GSTIN format) | P1 | ✅ FIXED |
| DEF-011 (rate limit order) | P1 | ✅ FIXED |
| DEF-012 (kyc_verified=TRUE) | P1 | ✅ FIXED |
| DEF-014 (missing updated_at) | P1 | ✅ FIXED |

**Net**: 12 PASS

### Workflow C (Wallet) — 14 Tests
| Defect | Severity | Status |
|--------|----------|--------|
| DEF-001 (SSL) | P0 | ✅ FIXED |
| DEF-002 (Sepolia unavailable) | P0 | 🔴 OPEN — 7 tests blocked |
| DEF-003 (missing bank table) | P0 | 🔴 OPEN — 2 tests blocked |
| DEF-007 (ethers.toUtf8Bytes) | P1 | ✅ FIXED |
| DEF-008 (verifyKYCOnChain param) | P1 | ✅ FIXED |
| DEF-009 (auditLog typo) | P1 | ✅ FIXED |
| DEF-017 (missing KYC check) | P2 | ✅ FIXED |

**Net**: 5 PASS, 9 FAIL

### Workflow D (Tokenisation) — 17 Tests
| Defect | Severity | Status |
|--------|----------|--------|
| DEF-001 (SSL) | P0 | ✅ FIXED |
| DEF-002 (Sepolia unavailable) | P0 | 🔴 OPEN — 7 tests blocked |
| DEF-004 (carbon_batches column) | P0 | 🔴 OPEN — 5 tests blocked |
| DEF-005 (credit submit 500) | P0 | 🔴 OPEN — 7 tests blocked |
| DEF-007 (ethers.toUtf8Bytes) | P1 | ✅ FIXED |
| DEF-013 (vintage message) | P2 | 🔴 OPEN — 1 test |

**Net**: 4 PASS, 13 FAIL

### Workflows E–I & Reconciliation — Not Executed
| Defect | Severity | Status |
|--------|----------|--------|
| DEF-001 (SSL) | P0 | ✅ FIXED (would block if run) |
| DEF-002 (Sepolia unavailable) | P0 | 🔴 OPEN — All blocked |

---

## Fix Verification Matrix

| Defect | Fix Applied | Verified By | Date |
|--------|-------------|-------------|------|
| DEF-001 | `e2e-setup.js` SSL detection | Workflow B PASS | 2026-11-28 |
| DEF-006 | `kyc_verified_at` in routes/tests | Workflow B PASS | 2026-11-28 |
| DEF-007 | `TextEncoder().encode()` | Workflow B PASS | 2026-11-28 |
| DEF-008 | `req.user.id` in wallet bind | Workflow C C2 PASS | 2026-11-28 |
| DEF-009 | `console.warn` in auditLog | Workflow C C2 PASS | 2026-11-28 |
| DEF-010 | GSTIN test data format | Workflow B B2 PASS | 2026-11-28 |
| DEF-011 | Rate limit check order | Workflow B B5/B9 PASS | 2026-11-28 |
| DEF-012 | `kyc_verified_at=NOW()` | Workflow B B7/B8 PASS | 2026-11-28 |
| DEF-014 | `ALTER TABLE ... ADD updated_at` | Workflow B all PASS | 2026-11-28 |
| DEF-015 | Removed non-existent columns | Workflow A all PASS | 2026-11-28 |

---

## Open Defects Requiring Action

| Priority | Defect | Owner | Target Date |
|--------|--------|-------|-------------|
| P0 | DEF-002: Mock Sepolia contracts | Backend Lead | 2026-12-05 |
| P0 | DEF-003: Add `user_bank_accounts` migration | DB Admin | 2026-12-05 |
| P0 | DEF-004: Fix `carbon_batches` test setup | QA Engineer | 2026-12-05 |
| P0 | DEF-005: Debug credit submission 500 | Backend Lead | 2026-12-10 |
| P1 | DEF-013: Fix vintage year message | Backend Engineer | 2026-12-10 |
| P2 | DEF-018: Implement password reset | Backend Lead | 2026-12-15 |
| P3 | DEF-021: Clear Jest interval | DevOps | 2026-12-15 |
| P3 | DEF-022: Fix cleanup FK order | QA Engineer | 2026-12-15 |

---

## Regression Watchlist
*These previously-fixed defects must not reappear:*

| Defect | Regression Test | Frequency |
|--------|----------------|-----------|
| DEF-001 (SSL) | All workflows connect to local DB | Every CI run |
| DEF-006 (kyc_verified) | Workflow B B7, B8 | Every CI run |
| DEF-007 (ethers) | Workflow B all, Workflow C C1 | Every CI run |
| DEF-014 (updated_at) | Workflow B all | Every CI run |

---

## Notes
- All fixes applied to `ethertrack-backend` only; frontend tests not yet executed
- Cloud Supabase paused (HTTP 402) — cannot be used for testing
- Local Supabase via Docker is stable and performant
- Total engineering time invested in baseline correction: ~16 hours