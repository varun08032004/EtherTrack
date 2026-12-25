# V1 Phase Readiness Checklist — 28 Nov 2026

## Phase Mapping: Technical Workflows → V1 Product Phases

| V1 Phase | Product Capability | Technical Workflows | Readiness |
|----------|-------------------|---------------------|-----------|
| **Phase 1: Identity & Access** | User onboarding, KYC, wallet binding | A (Auth), B (KYC), C (Wallet) | 🟡 **Partial** |
| **Phase 2: Credit Origination** | Project submission, validation, tokenisation | D (Tokenisation) | 🔴 **Not Ready** |
| **Phase 3: Marketplace** | Listing, buying, selling, portfolio | C (Wallet), E (Portfolio), F (Buying), G (Selling) | 🔴 **Not Ready** |
| **Phase 4: Retirement & Compliance** | Credit retirement, audit, reporting | H (Retirement), I (Scenarios) | 🔴 **Not Ready** |
| **Phase 5: Reconciliation & Ops** | Financial/blockchain reconciliation | Reconciliation | 🔴 **Not Ready** |

## Phase 1: Identity & Access — DETAILED STATUS

| Capability | Tests | Status | Blockers |
|------------|-------|--------|----------|
| User Registration | A1–A4 | ✅ **READY** | |
| Email Verification | A8–A9 | ✅ **READY** | |
| Login/Logout | A5–A7, A13 | ✅ **READY** | |
| JWT Token Management | A10–A12 | ✅ **READY** | |
| Password Reset | A15 | ⚠️ **MISSING** | Endpoint not implemented |
| KYC Individual Submission | B1, B3, B4, B6 | ✅ **READY** | |
| KYC Business Submission | B2 | ✅ **READY** | GSTIN format fixed |
| KYC Admin Approve/Reject | B7, B8 | ✅ **READY** | `kyc_verified_at` fixed |
| KYC Resubmission | B9, B11 | ✅ **READY** | Rate limit logic fixed |
| KYC Audit Trail | B10 | ✅ **READY** | |
| Wallet Binding Gate | B12 | ✅ **READY** | KYC check added to wallet bind |
| Wallet Binding (on-chain) | C1, C3, C4, C5, C6, C9, C14 | ❌ **BLOCKED** | Sepolia contract unavailable |
| Wallet Balance/Status | C6, C7 | ✅ **READY** (off-chain) | |
| Deposit/Withdrawal KYC Gates | C8, C10 | ✅ **READY** | |
| Bank Account Management | C11, C12 | ❌ **BLOCKED** | Missing `user_bank_accounts` table |

**Phase 1 Readiness**: **65%** — Core identity/KYC ready; wallet on-chain binding and bank accounts blocked.

---

## Phase 2: Credit Origination — DETAILED STATUS

| Capability | Tests | Status | Blockers |
|------------|-------|--------|----------|
| Credit Project Submission | D1, D3, D8, D9, D10 | ❌ **BLOCKED** | 500 errors, validation gaps |
| Submission Validation | D2, D4, D5, D6 | ✅ **READY** | |
| Vintage Year Validation | D7 | ❌ **BLOCKED** | Message mismatch |
| View Submissions | D11 | ❌ **BLOCKED** | 500 error |
| Delete Pending Submission | D12 | ❌ **BLOCKED** | 500 error |
| Delete Approved Credit | D13–D17 | ❌ **BLOCKED** | Schema mismatch (`user_id` vs `developer_id`) |

**Phase 2 Readiness**: **15%** — Only validation logic works; submission CRUD broken.

---

## Phase 3: Marketplace — DETAILED STATUS

| Capability | Workflow | Status |
|------------|----------|--------|
| Portfolio View | E | NOT TESTED |
| Buy Order Creation | F | NOT TESTED |
| Trade Execution | F | NOT TESTED |
| Sell Listing Creation | G | NOT TESTED |
| Listing Management | G | NOT TESTED |
| Trade Settlement | F, G | NOT TESTED |

**Phase 3 Readiness**: **0%** — No tests executed.

---

## Phase 4: Retirement & Compliance — DETAILED STATUS

| Capability | Workflow | Status |
|------------|----------|--------|
| Credit Retirement | H | NOT TESTED |
| Retirement Audit Trail | H | NOT TESTED |
| BRSR Reporting | I | NOT TESTED |
| Emissions Reporting | I | NOT TESTED |

**Phase 4 Readiness**: **0%** — No tests executed.

---

## Phase 5: Reconciliation & Ops — DETAILED STATUS

| Capability | Workflow | Status |
|------------|----------|--------|
| Financial Reconciliation | Reconciliation | NOT TESTED |
| Blockchain Reconciliation | Reconciliation | NOT TESTED |
| Ledger Integrity | Reconciliation | NOT TESTED |

**Phase 5 Readiness**: **0%** — No tests executed.

---

## Go/No-Go Criteria for Jan 1, 2027 Demo

| Criterion | Target | Current | Status |
|-----------|--------|---------|--------|
| Phase 1 Identity & Access | 100% | 65% | 🔴 **NO-GO** |
| Phase 2 Credit Origination | 100% | 15% | 🔴 **NO-GO** |
| Phase 3 Marketplace | 100% | 0% | 🔴 **NO-GO** |
| Phase 4 Retirement | 100% | 0% | 🔴 **NO-GO** |
| Phase 5 Reconciliation | 100% | 0% | 🔴 **NO-GO** |
| **Overall** | **100%** | **~16%** | 🔴 **NO-GO** |

---

## Critical Path to Jan 1, 2027

### Immediate (Week 1–2)
1. **Mock Sepolia contracts** in test environment — unblocks Workflows C, D, E, F, G
2. **Add `user_bank_accounts` table** — unblocks Workflow C11, C12
3. **Fix `carbon_batches` test setup** — replace `user_id` with `developer_id` in `e2e-setup.js:244`
4. **Fix credit submission 500 errors** — debug validation/schema in credit route

### Short-term (Week 3–4)
5. Execute Workflows E, F, G, H, I, Reconciliation
6. Fix validation message mismatches (D7)
7. Add missing `user_bank_accounts` migration
8. Verify Sepolia testnet connectivity for on-chain tests

### Medium-term (Month 2)
9. Achieve 80%+ pass rate across all workflows
10. Load test critical paths (KYC, wallet bind, trade)
11. Security audit of authentication/authorization
12. Documentation & runbooks for pilot users

---

## Risk Register

| Risk | Impact | Likelihood | Mitigation |
|------|--------|------------|------------|
| Sepolia testnet unstable | High | Medium | Use local Anvil fork for deterministic tests |
| `user_bank_accounts` schema changes | Medium | High | Add migration before test execution |
| Credit submission validation logic | High | High | Pair-program with domain expert |
| KYC on-chain registration flakiness | Medium | Medium | Mock in CI, real in staging |
| Bank account table missing | High | Certain | Add migration immediately |

---

## Sign-off Requirements

Before Jan 1, 2027 demo, each phase requires:

- [ ] **Phase 1**: All 31 tests pass (A:15, B:12, C:14 with mocks)
- [ ] **Phase 2**: All 17 tests pass (D:17 with mocks)
- [ ] **Phase 3**: All ~45 tests pass (E, F, G with mocks)
- [ ] **Phase 4**: All ~30 tests pass (H, I with mocks)
- [ ] **Phase 5**: All ~10 tests pass (Reconciliation)
- [ ] **Integration**: Full E2E happy path (register → KYC → wallet → buy → sell → retire)
- [ ] **Performance**: <2s p95 for KYC submit, <1s for wallet bind, <3s for trade
- [ ] **Security**: Penetration test passed, no critical vulns
- [ ] **Documentation**: API docs, runbooks, pilot user guides complete

**Current Verdict**: **NO-GO** for Jan 1, 2027 demo. Minimum 6–8 weeks of focused engineering required.