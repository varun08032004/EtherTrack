# BLOCKER REGISTER — 12 December 2026

## Summary

| ID | Severity | Workflow(s) | Status | Owner |
|----|----------|-------------|--------|-------|
| BLOCKER-001 | CRITICAL | F, G, I, Reconciliation | **UNRESOLVED** | Backend Lead |
| BLOCKER-002 | HIGH | E | **OPEN** | Backend Lead |
| BLOCKER-003 | HIGH | E | **OPEN** | Backend Lead |
| BLOCKER-004 | HIGH | H | **OPEN** | Backend Lead |
| BLOCKER-005 | MEDIUM | E, H | **OPEN** | Backend Lead |
| BLOCKER-006 | LOW | E, H | **OPEN** | QA |

---

## BLOCKER-001: TypeScript/pg Module Resolution Conflict

**Severity**: CRITICAL  
**Workflows Blocked**: F (Buying), G (Selling), I (Scenarios), Reconciliation  
**Status**: UNRESOLVED  
**Root Cause**: Jest `moduleNameMapper` required to mock TypeScript services (OrderBookService, InventoryService, SettlementEngine, etc.) breaks `pg` module resolution with error: `TypeError: pgTypes.getTypeParser is not a function`

### Technical Details
- Jest's `moduleNameMapper` intercepts module resolution before `ts-jest` transformation
- When `pg` is required by `db/pool.js` → `routes/auth.js` → test files, the mapper interferes with `pg-types` internal resolution
- Without `moduleNameMapper`, TypeScript files (`.ts`) fail to parse: `SyntaxError: Unexpected token 'export'`
- With `moduleNameMapper`, `pg` fails to initialize: `TypeError: pgTypes.getTypeParser is not a function`

### Attempted Solutions
| Attempt | Config | Result |
|---------|--------|--------|
| 1 | `jest.config.typescript.mjs` with `moduleNameMapper` for TS services | pg fails |
| 2 | `setupFilesAfterEnv` with `jest.mock()` for TS services | Module resolution happens before mocks |
| 3 | `setupFiles` with `jest.mock()` for TS services | Same — resolution before mocks |
| 4 | `jest.config.workflow.mjs` (existing) | pg fails — same issue |
| 5 | Compile TS to JS first (`tsc`) | 200+ TS errors in codebase |

### Workaround Options
| Option | Effort | Risk |
|--------|--------|------|
| A: Fix all 200+ TS errors, compile to JS, run tests against JS | 3-5 days | High — may introduce new bugs |
| B: Isolate TS tests with fully mocked DB (like workflow tests) | 2-3 days | Medium — requires extensive mocking |
| C: Accept narrowed demo scope (A-D only) | 0 days | Low — but limits demo |
| D: Use separate Jest project for TS tests with no pg | 1-2 days | Medium — complex config |

### Recommendation
**Option C (narrowed scope) for Jan 1 demo** — Document as known limitation.  
**Option B for Pilot Ready** — Invest in proper TS test isolation post-demo.

---

## BLOCKER-002: Portfolio E10 Batch Token Lookup Returns Null

**Severity**: HIGH  
**Workflow**: E (Portfolio)  
**Test**: E10 - "Can look up batch by token ID"  
**Status**: OPEN  

**Error**: `Expected: "e33e51de-4235-499e-aa11-6645fff68652", Received: null`

**Location**: `routes/portfolio.js:941` — `GET /api/portfolio/batch-by-token/:tokenId`

**Root Cause**: `createTestCreditProject` in `e2e-setup.js` creates batch with `tokenId` but the `batch-by-token` query may not find it due to:
- `token_id` not being set on the batch record
- Transaction rollback in test cleanup
- Mismatch between `tokenId` parameter and `token_id` column

**Fix Required**: Debug `createTestCreditProject` token_id assignment and verify batch record has `token_id` populated.

---

## BLOCKER-003: Portfolio Endpoints Return HTTP 500

**Severity**: HIGH  
**Workflow**: E (Portfolio)  
**Tests**: E11 (KYC status), E12 (Duplicate retirement), E13 (Emissions summary), E14 (Ownership transfer)  
**Status**: OPEN  

**Error**: `expected 200 "OK", got 500 "Internal Server Error"`

**Root Causes**:
1. **CacheStrategy Redis unavailable** — `services/cacheStrategy.js` requires Redis but test environment has no Redis server
2. **Missing retirements table** — FIXED via migration `20261211000000`
3. **Trade/listing endpoints not mocked** — E14 calls marketplace endpoints that require TypeScript services

**Fix Required**:
- Mock CacheStrategy in test setup or provide test Redis
- Ensure all dependencies for portfolio endpoints are available in test context

---

## BLOCKER-004: Retirement FK Violations

**Severity**: HIGH  
**Workflow**: H (Retirement)  
**Tests**: H1-H15 (multiple)  
**Status**: OPEN  

**Error**: `insert or update on table "retirements" violates foreign key constraint "retirements_batch_id_fkey"`

**Location**: `e2e-setup.js:359` — cleanup deletes `carbon_batches` before `retirements`

**Root Cause**: Test cleanup ordering — `carbon_batches` deleted while `retirements` records still reference them via `batch_id` FK.

**Fix Required**: 
- Update cleanup ordering in `e2e-setup.js` to delete `retirements` before `carbon_batches`
- Or add `ON DELETE CASCADE` to FK constraint (requires migration)

---

## BLOCKER-005: CacheStrategy Redis Dependency

**Severity**: MEDIUM  
**Workflows**: E (Portfolio), H (Retirement)  
**Status**: OPEN  

**Error**: Cache GET/SET errors in test output: `Cache GET error`, `Cache SET error`

**Root Cause**: `services/cacheStrategy.js` uses Upstash Redis client but test environment has no Redis. The mock in `jest.setup.e2e.js` only mocks `firebase-admin`, not Redis.

**Fix Required**: 
- Add Redis mock to `jest.setup.e2e.js` or `jest.setup.typescript.mjs`
- Or spin up test Redis container (Docker)

---

## BLOCKER-006: Fractional Quantity Test Mismatch

**Severity**: LOW  
**Workflows**: E (Portfolio), H (Retirement)  
**Tests**: E15, H15  
**Status**: OPEN  

**Error**: `Expected value: 500, Received array: [200, 400]`

**Root Cause**: Test expects HTTP 500 for fractional quantities but endpoint accepts them (returns 200 or 400).

**Fix Required**: Update test expectation to match actual implementation behavior.

---

## Tracking

| Blocker | Created | Target Resolution | Actual Resolution |
|---------|---------|-------------------|-------------------|
| BLOCKER-001 | 12-Dec-2026 | 15-Dec-2026 | — |
| BLOCKER-002 | 12-Dec-2026 | 13-Dec-2026 | — |
| BLOCKER-003 | 12-Dec-2026 | 13-Dec-2026 | — |
| BLOCKER-004 | 12-Dec-2026 | 13-Dec-2026 | — |
| BLOCKER-005 | 12-Dec-2026 | 14-Dec-2026 | — |
| BLOCKER-006 | 12-Dec-2026 | 14-Dec-2026 | — |

---

**Register Updated**: 12 December 2026  
**Next Review**: 13 December 2026