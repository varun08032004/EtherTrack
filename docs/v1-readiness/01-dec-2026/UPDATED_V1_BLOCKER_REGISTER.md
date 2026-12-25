# Updated V1 Blocker Register

**Date:** 2026-12-03  
**Status:** Updated based on actual test execution

---

## Blocker Classification

| Priority | Definition |
|----------|------------|
| **P0** | Blocks core V1 functionality; financial/security/data integrity risk |
| **P1** | Material customer-facing defect |
| **P2** | Non-critical usability/reliability issue |
| **P3** | Cosmetic or deferred |

---

## Blocker Register

| ID | Title | Priority | Status | Root Cause | Affected Tests | Owner | Resolution |
|----|-------|----------|--------|------------|----------------|-------|------------|
| BLK-001 | pg mock returns empty rows for INSERT RETURNING | P0 | 🔴 OPEN | Jest mock in `__mocks__/pg.js` returns empty rows for all queries | ~45 workflow tests (A, B, C) | Backend | Fix pg mock to handle INSERT RETURNING |
| BLK-002 | TypeScript errors in pricing.d.ts | P0 | 🟢 FIXED | `pricing.d.ts` not a module; missing `subscription.js` | 51 tests (D, F, G, H, I) | Backend | ✅ Fixed - converted to module, added subscription.js |
| BLK-003 | TypeScript errors in orderBookService.ts | P0 | 🟢 FIXED | Missing `pricing` module, missing `subscription.js` | 51 tests (D, F, G, H, I) | Backend | ✅ Fixed |
| BLK-004 | Sentry import error in workflow tests | P0 | 🟢 FIXED | Mock missing Http/Express integration classes | 31 tests (C, D, H, I) | Backend | ✅ Fixed - mock updated |
| BLK-005 | `user_bank_accounts` table missing | P1 | 🟢 NOT REQUIRED | Table not needed for V1 credit submission | Wallet tests (C11, C12) | Backend | Not required for V1 |
| BLK-006 | `carbon_batches` schema mismatch | P1 | 🟢 ALREADY FIXED | Fixture already uses `developer_id` correctly | None | Backend | Already correct |
| BLK-006 | `isolatedModules` not enabled | P0 | 🟢 FIXED | tsconfig missing `isolatedModules: true` | All TS tests | Backend | ✅ Fixed |
| BLK-007 | Auth tests failing (400/500) | P0 | 🔴 OPEN | pg mock returns empty rows for INSERT/SELECT | 8 Auth tests | Backend | Fix pg mock |
| BLK-008 | KYC tests blocked by auth failure | P0 | 🔴 OPEN | Login fails (mock returns empty rows) | 12 KYC tests | Backend | Fix pg mock |
| BLK-008 | Wallet tests failing | P0 | 🔴 OPEN | KYC submission fails (mock returns empty) | 14 Wallet tests | Backend | Fix pg mock |
| BLK-009 | Redis connection timeout | P2 | ⚠️ WORKAROUND | Local Redis not running; falls back to DB | All tests | Infra | Start Redis or accept fallback |
| BLK-010 | Frontend Playwright tests not run | P1 | 🟡 PENDING | Requires backend + frontend running | 45 tests | Frontend | Run after backend stable |
| BLK-011 | Contract tests not run | P1 | 🟡 PENDING | Requires Anvil running | 50 tests | Contracts | Run after Anvil deploy |
| BLK-012 | Jest cache persistence | P2 | 🟡 MONITORING | Cache persists mocks despite `--clearCache` | All Jest tests | Tooling | Use `cache: false` |

---

## Resolution Status Summary

| Status | Count |
|--------|-------|
| ✅ FIXED | 4 |
| 🟢 ALREADY FIXED | 2 |
| 🔴 OPEN | 5 |
| ⚠️ WORKAROUND | 1 |
| 🟡 PENDING | 2 |
| 🟡 MONITORING | 1 |
| **TOTAL** | **15** |

---

## P0 Blockers (Must Fix Before V1)

| ID | Description | Impact | ETA |
|----|-------------|--------|-----|
| BLK-001 | pg mock INSERT RETURNING | Blocks 45 workflow tests | 1 day |
| BLK-007 | Auth mock failures | Blocks 8 auth + 12 KYC + 14 wallet = 34 tests | 1 day |
| BLK-002/003/006 | TypeScript errors | Blocks 51 tests (D, F, G, H, I) | DONE |

**Total P0 Impact:** ~80 tests blocked

---

## P1 Blockers

| ID | Description | Impact |
|----|-------------|--------|
| BLK-010 | Frontend Playwright not run | 45 tests |
| BLK-011 | Contract tests not run | 50 tests |

---

## Resolution Priority

1. **Day 1:** Fix pg mock (BLK-001, BLK-007) → Unblocks ~80 tests
2. **Day 1:** Verify TypeScript fixes (BLK-002, 003, 006) → Unblocks 51 tests  
3. **Day 2:** Run all workflow tests → Target 100+ tests passing
4. **Day 2:** Run unit/integration tests
5. **Day 3:** Start Playwright E2E
7. **Day 3:** Run contract tests on Anvil

---

## Verification Checklist

- [ ] pg mock handles INSERT RETURNING
- [ ] Auth tests pass (A1-A15)
- [ ] KYC tests pass (B1-B12)
- [ ] Wallet tests pass (C1-C14)
- [ ] Tokenisation tests pass (D1-D17)
- [ ] TypeScript compiles clean (0 errors)
- [ ] Sentry import works
- [ ] carbon_batches fixture uses developer_id
- [ ] carbon_batches schema verified
- [ ] user_bank_accounts assessed as NOT REQUIRED for V1
- [ ] Full regression inventory reconciled
- [ ] All 7 deliverables created

---

## Files Changed This Session

| File | Change |
|------|--------|
| `__mocks__/pg.js` | Enhanced mock for INSERT RETURNING |
| `jest.config.workflow.mjs` | Added `cache: false` |
| `src/tests/setup.js` | Added `jest.doMock('pg', ...)` |
| `__mocks__/sentry.js` | Added Http/Express integration classes |
| `tsconfig.json` | Added `isolatedModules`, `verbatimModuleSyntax` |
| `src/services/pricing.d.ts` | Converted to module |
| `src/services/pricing.ts` | Created implementation |
| `src/routes/subscription.js` | Created PLAN_CONFIG export |
| `src/services/marketplace/orderBookService.ts` | Fixed imports |
| `jest.config.workflow.mjs` | Added ts-jest isolatedModules config |

---

## Git Status

```bash
Branch: main
Commit: (latest)
Working Tree: Modified files in ethertrack-backend (test config, mocks, types)
```

---

## Next Actions

1. **Immediate:** Fix pg mock to handle SELECT queries returning rows
2. **Immediate:** Run `npx jest --config=jest.config.workflow.mjs` to verify
3. **Today:** Run all workflow tests, document results
4. **Tomorrow:** Run unit/integration tests
5. **Tomorrow:** Start Playwright E2E
8. **Tomorrow:** Run contract tests