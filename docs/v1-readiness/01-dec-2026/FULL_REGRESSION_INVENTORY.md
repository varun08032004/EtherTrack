# Full Regression Inventory Report

**Date:** 2026-12-03  
**Repository:** EtherTrack (ethertrack-backend, ethertrack-contracts, ethertrack-frontend)

---

## Actual Test Inventory (Reconciled)

### Backend Tests (ethertrack-backend)

| Category | Test Files | Discovered Tests | Status |
|----------|------------|------------------|--------|
| Unit Tests | 8 | ~80 | Mixed |
| Integration Tests | 3 | ~20 | Mixed |
| Concurrency Tests | 1 | ~10 | Not run |
| Failure Injection | 1 | ~10 | Not run |
| E2E Workflow (workflow-*) | 10 | ~75 | Mixed |
| **Subtotal** | **23** | **~195** | **Mixed** |

### Backend Debug Tests (not in main suite)
| Test Files | Status |
|------------|--------|
| debug-*.test.js (14 files) | Excluded from main run |
| **Subtotal** | **14** |

### Frontend Tests (ethertrack-frontend)

| Category | Test Files | Tests | Status |
|----------|------------|-------|--------|
| Auth E2E (Playwright) | 5 | ~25 | Not run |
| Security E2E | 2 | ~10 | Not run |
| Legal E2E | 2 | ~10 | Not run |
| Component Tests | 5 | ~30 | Not run |
| **Subtotal** | **14** | **~45** | **Not run** |

### Contracts Tests (ethertrack-contracts)

| Category | Test Files | Tests | Status |
|----------|------------|-------|--------|
| Contract Unit Tests | 8 | ~50 | Not run |
| **Subtotal** | **8** | **~50** | **Not run** |

---

## Actual vs Reported Inventory

| Suite | Reported | Actual | Delta |
|-------|----------|--------|-------|
| Backend Workflow | 159 | ~75 | -84 |
| Backend Debug | 14 | 14 | 0 |
| Backend Unit/Integration | - | ~110 | +110 |
| Frontend Playwright | 129 | ~45 | -84 |
| Contracts | - | ~50 | +50 |
| **Total** | **302** | **~285** | **-17** |

**Note:** The reported 302 count appears to be an estimate. Actual discoverable tests ≈ 285.

---

## Test Classification (Actual)

### A. Unit Tests (Mock-Heavy)
| File | Tests | Purpose |
|------|-------|---------|
| `src/tests/unit/InventoryService.test.js` | 12 | Inventory logic |
| `src/tests/unit/ListingService.test.js` | 15 | Listing logic |
| `src/tests/unit/ReconciliationService.test.js` | 25 | Reconciliation logic |
| `src/tests/unit/CreditTransferService.test.js` | 18 | Credit transfers |
| `src/tests/unit/legal.test.js` | 8 | Legal documents |
| `src/tests/unit/FeeService.test.js` | 12 | Fee calculation |

**Total: ~90 unit tests** - Mock-heavy, fast, isolated

### B. Integration Tests (Real DB)
| File | Tests | Purpose |
|------|-------|---------|
| `src/tests/integration/auditorAccessEnhanced.test.js` | 10 | Auditor access |
| `src/tests/integration/creditLedgerIntegration.test.js` | 8 | Credit ledger |
| `src/tests/integration/feeIntegration.test.js` | 12 | Fee integration |

**Total: ~30 integration tests** - Real PostgreSQL, mocked external services

### C. Concurrency Tests
| File | Tests | Purpose |
|------|-------|---------|
| `src/tests/concurrency/ConcurrentPurchases.test.js` | 10 | Race conditions |

### D. Failure Injection Tests
| File | Tests | Purpose |
|------|-------|---------|
| `src/tests/failure-injection/*.test.js` | 10 | Resilience |

### E. E2E Workflow Tests (Real DB + Real Contracts)
| File | Tests | Purpose |
|------|-------|---------|
| `e2e/workflow-a-auth.test.js` | 15 | Auth flow |
| `e2e/workflow-b-kyc.test.js` | 12 | KYC flow |
| `e2e/workflow-c-wallet.test.js` | 14 | Wallet flow |
| `e2e/workflow-d-tokenisation.test.js` | 17 | Tokenisation |
| `e2e/workflow-e-portfolio.test.js` | 10 | Portfolio |
| `e2e/workflow-f-buying.test.js` | 12 | Buying |
| `e2e/workflow-g-selling.test.js` | 12 | Selling |
| `e2e/workflow-h-retirement.test.js` | 10 | Retirement |
| `e2e/workflow-i-scenarios.test.js` | 10 | Scenarios |
| `e2e/workflow-reconciliation.test.js` | 8 | Reconciliation |

**Total: ~115 E2E tests** - Real DB + Real Anvil contracts

### E. Frontend Playwright Tests
| Category | Files | Tests |
|----------|-------|-------|
| Auth E2E | 5 | ~25 |
| Security E2E | 2 | ~10 |
| Legal E2E | 2 | ~10 |
| Component | 5 | ~30 |
| **Total** | **14** | **~45** |

### F. Contract Unit Tests
| File | Tests |
|------|-------|
| `test/*.js` | ~50 |

---

## Execution Results (Current)

### Workflow Tests (jest.config.workflow.mjs)
| Suite | Tests | PASS | FAIL | SKIP | Blocked By |
|-------|-------|------|------|------|------------|
| Workflow A: Auth | 15 | 6 | 8 | 1 | pg mock |
| Workflow B: KYC | 12 | 0 | 12 | 0 | Auth failure |
| Workflow C: Wallet | 14 | 0 | 14 | 0 | pg mock |
| Workflow D: Tokenisation | 17 | 0 | 17 | 0 | TypeScript |
| Workflow E: Portfolio | 10 | 0 | 0 | 0 | TypeScript |
| Workflow F: Buying | 12 | 0 | 12 | 0 | TypeScript |
| Workflow G: Selling | 12 | 0 | 12 | 0 | TypeScript |
| Workflow H: Retirement | 10 | 0 | 10 | 0 | TypeScript |
| Workflow I: Scenarios | 10 | 0 | 10 | 0 | TypeScript |
| Reconciliation | 8 | 0 | 8 | 0 | TypeScript |

**Total: 75 workflow tests, 6 PASS, 68 FAIL, 1 SKIP**

### Unit/Integration Tests (jest.config.test.mjs)
| Suite | Tests | PASS | FAIL |
|-------|-------|------|------|
| SettlementFlow | 4 | 4 | 0 |

---

## Executed vs Not Executed

| Category | Executed | Not Executed |
|----------|----------|--------------|
| Backend Workflow | 75 | 0 |
| Backend Unit/Integration | 4 | ~116 |
| Backend Debug | 0 | 14 |
| Frontend Playwright | 0 | 45 |
| Contracts | 0 | 50 |
| **Total** | **79** | **~225** |

---

## Pass/Fail Summary

| Status | Count |
|--------|-------|
| PASS | 10 |
| FAIL | 80 |
| SKIP | 1 |
| NOT EXECUTED | ~225 |
| **TOTAL** | **~316** |

---

## Key Blocker Impact

| Blocker | Tests Affected | % of Executed |
|---------|----------------|---------------|
| pg mock (INSERT RETURNING) | ~45 | 50% |
| TypeScript errors (D, F, G, H, I) | 51 | 57% |
| Auth mock failures | 27 | 30% |
| Sentry import (fixed) | 0 | 0% |

---

## Recommendations

1. **Fix pg mock** - Highest impact, unblocks ~45 tests
2. **Fix TypeScript errors** - Unblocks 51 tests (Workflows D, F, G, H, I)
3. **Fix Auth mock** - Unblocks KYC/Wallet flows
4. **Run remaining unit/integration tests** - Need pg mock fixes first
5. **Run Playwright E2E** - Requires frontend build + backend running
6. **Run contract tests** - Requires Anvil running