# Baseline Repository State

**Audit Date:** 2 December 2026  
**Project:** EtherTrack Carbon Intelligence  
**Batch:** 1 — Test Environment Recovery & Reproducible Engineering Baseline

---

## 1. Git State

| Property | Value |
|----------|-------|
| Current Branch | `main` |
| Commit Hash | `fc6e75f5e89191e71d2faa4fe4ada4a7042e3313` |
| Other Branches | `backup/old-main`, `release/batch-v1`, `reorg/production-structure` |

### Modified Tracked Files (37)

| File | Status |
|------|--------|
| ethertrack-backend/check-db.js | M |
| ethertrack-backend/check-schema.js | M |
| ethertrack-backend/check_columns.js | D |
| ethertrack-backend/check_indexes.js | M |
| ethertrack-backend/check_users.js | M |
| ethertrack-backend/cron/jobs.js | M |
| ethertrack-backend/db/migrations/081_function_only.sql | D |
| ethertrack-backend/db/migrations/081_get_conversion_at_date_and_calc_immutability.sql | D |
| ethertrack-backend/db/migrations/081_rest.sql | D |
| ethertrack-backend/db/migrations/081_step1.sql | D |
| ethertrack-backend/db/migrations/081_step2.sql | D |
| ethertrack-backend/db/migrations/081_step3.sql | D |
| ethertrack-backend/db/migrations/081_step4.js | D |
| ethertrack-backend/db/migrations/081_step4.sql | D |
| ethertrack-backend/db/pool.js | M |
| ethertrack-backend/fix_all_checksums.js | D |
| ethertrack-backend/fix_checksum.js | D |
| ethertrack-backend/jest.config.test.mjs | M |
| ethertrack-backend/lib/firebaseAdmin.js | M |
| ethertrack-backend/middleware/auth.js | M |
| ethertrack-backend/noTransform.js | M |
| ethertrack-backend/package-lock.json | M |
| ethertrack-backend/package.json | M |
| ethertrack-backend/routes/auth.js | M |
| ethertrack-backend/routes/kyc.js | M |
| ethertrack-backend/routes/market.js | M |
| ethertrack-backend/routes/operator-trading.js | M |
| ethertrack-backend/routes/opsIntegrationPricing.js | M |
| ethertrack-backend/routes/portfolio.js | M |
| ethertrack-backend/routes/reports.js | M |
| ethertrack-backend/routes/subscription.js | M |
| ethertrack-backend/routes/trades.js | M |
| ethertrack-backend/routes/verify.js | M |
| ethertrack-backend/routes/wallet.js | M |
| ethertrack-backend/seed_comprehensive.js | M |
| ethertrack-backend/seed_final.js | M |
| ethertrack-backend/seed_test_data.js | M |
| ethertrack-backend/server.js | M |
| ethertrack-backend/services/certificates.js | M |
| ethertrack-backend/services/email/index.js | M |
| ethertrack-backend/services/email/templates.js | M |
| ethertrack-backend/services/pdfGenerator.js | M |
| ethertrack-backend/services/pricing.js | M |
| ethertrack-backend/services/redis.js | M |
| ethertrack-backend/src/domain/types.ts | M |
| ethertrack-backend/src/services/activityNormalizationService.ts | M |
| ethertrack-backend/src/services/calculationEngine/CalculationEngine.ts | M |
| ethertrack-backend/src/services/credit-transfer/CreditTransferService.ts | M |
| ethertrack-backend/src/services/custody/CustodyAdapter.ts | M |
| ethertrack-backend/src/services/custody/LedgerCustodyAdapter.ts | M |
| ethertrack-backend/src/services/custody/OnChainCustodyAdapter.ts | M |
| ethertrack-backend/src/services/listing/ListingService.ts | M |
| ethertrack-backend/src/services/marketplace/orderBookService.ts | M |
| ethertrack-backend/src/services/payment/PaymentService.ts | M |
| ethertrack-backend/src/services/settlement/SettlementEngine.ts | M |
| ethertrack-backend/src/tests/setup.js | M |
| ethertrack-backend/src/tests/unit/ListingService.test.js | M |
| ethertrack-backend/test-db.js | M |
| ethertrack-frontend/.env.example | M |
| ethertrack-frontend/package-lock.json | M |
| ethertrack-frontend/package.json | M |
| ethertrack-frontend/public/index.html | M |
| ethertrack-frontend/src/App.js | M |
| ethertrack-frontend/src/components/CarbonCredits.js | M |
| ethertrack-frontend/src/components/EditProfile.js | M |
| ethertrack-frontend/src/components/PlanSelection.js | M |
| ethertrack-frontend/src/components/Portfolio.js | M |
| ethertrack-frontend/src/components/Signup.js | M |
| ethertrack-frontend/src/components/SubscriptionBilling.js | M |
| ethertrack-frontend/src/components/dashboard/Dashboard.js | M |
| ethertrack-frontend/src/components/dashboard/DashboardCards.js | M |
| ethertrack-frontend/src/constants/dashboard.js | M |
| ethertrack-frontend/src/context/PortfolioContext.js | M |
| ethertrack-frontend/src/hooks/useDashboardData.js | M |
| package-lock.json | M |
| package.json | M |
| supabase/migrations/20260809141054_add_missing_financial_tables.sql | M |
| supabase/migrations/20260809141957_audit_hardening_indexes_and_rls.sql | D |

### Untracked Files (100+)

Key untracked directories/files:
- `docs/audits/` — Audit documentation
- `docs/database/` — Database documentation
- `docs/v1-readiness/` — Readiness documentation
- `ethertrack-backend/__mocks__/` — Additional mocks
- `ethertrack-backend/artifacts/` — Build artifacts
- `ethertrack-backend/e2e/` — E2E tests
- `ethertrack-backend/services/email/data/` — Email templates
- `ethertrack-backend/src/lib/consentPurposes.js` — Library file
- `ethertrack-backend/src/lib/idempotency.js` — Library file
- `ethertrack-backend/src/services/inventory/` — Inventory service
- `ethertrack-backend/src/services/reconciliation/` — Reconciliation service
- `ethertrack-backend/src/tests/legal.test.js` — Test file
- `ethertrack-backend/src/tests/unit/CreditTransferService.test.js` — Test file
- `ethertrack-backend/src/tests/unit/InventoryService.test.js` — Test file
- `ethertrack-backend/src/tests/unit/ReconciliationService.test.js` — Test file (3 versions)
- `ethertrack-backend/src/tests/unit/legal.test.js` — Test file
- `ethertrack-backend/src/global.d.ts` — Type definitions
- `ethertrack-backend/src/tests/setup.mjs` — Test setup
- `ethertrack-backend/jest.config.e2e.mjs` — Jest config
- `ethertrack-backend/jest.setup.e2e.js` — Jest setup
- `ethertrack-backend/debug-*.js` — Debug scripts (20+)
- `ethertrack-backend/fix-*.js` — Fix scripts (15+)
- `ethertrack-backend/check-*.js` — Check scripts (25+)
- `ethertrack-backend/seed-*.js` — Seed scripts (3)
- `ethertrack-backend/test-*.js` — Test scripts (10+)
- `ethertrack-backend/verify-*.js` — Verify scripts (8+)
- `ethertrack-frontend/babel.config.json` — Babel config
- `ethertrack-frontend/jest.config.js` — Jest config
- `ethertrack-frontend/tsconfig.e2e.json` — TS config
- `ethertrack-frontend/src/components/LegalDocument.jsx` — Component
- `ethertrack-frontend/src/components/LegalDocument.test.jsx` — Test
- `ethertrack-frontend/src/components/LegalDocumentModal.jsx` — Component
- `ethertrack-frontend/src/components/LegalMarkdown.jsx` — Component
- `ethertrack-frontend/src/components/LegalPageLayout.jsx` — Component
- `ethertrack-frontend/src/components/MarkdownRenderer.jsx` — Component
- `ethertrack-frontend/src/components/test-setup.js` — Test setup
- `ethertrack-frontend/src/hooks/useSWRCache.js` — Hook
- `ethertrack-frontend/src/pages/` — Pages directory
- `ethertrack-frontend/playwright-junit.xml` — Playwright results
- `ethertrack-frontend/playwright-report/` — Playwright report
- `ethertrack-frontend/playwright-results.json` — Playwright results
- `supabase/migrations/20260101000000_base_schema.sql` — Migration
- `supabase/migrations/20260809141054_add_missing_financial_tables.sql` — Migration
- `supabase/migrations/20260810080922_complete_reconciliation_jobs.sql` — Migration
- `supabase/migrations_backup/` — Migration backup
- `ethertrack-backend/db/migrations/086_fix_trigger_errcode_v2.sql` — Migration
- `ethertrack-backend/db/migrations/090_legal_documents_consent.sql` — Migration
- `ethertrack-backend/db/migrations/091_legal_revoke_requests.sql` — Migration
- `ethertrack-backend/db/migrations/092_trade_quotes.sql` — Migration
- `ethertrack-backend/db/migrations/093_credit_reservations.sql` — Migration
- Plus 200+ additional untracked files

---

## 2. Project Structure

### Backend Entry Points
| File | Purpose | Status |
|------|---------|--------|
| `server.js` | **ACTIVE RUNTIME** — Express app, 964 lines, all routes mounted | Verified active |
| `src/app.ts` | TypeScript service initialization (SettlementEngine, ListingService, etc.) | **UNUSED** — never imported by server.js |
| `src/tests/setup.js` | Jest global setup | Active for tests |

### Frontend Entry Points
| File | Purpose |
|------|---------|
| `src/index.js` | React entry point |
| `src/App.js` | Main app component with routing |

### Package Manifests
| File | Type |
|------|------|
| `ethertrack-backend/package.json` | CommonJS, main: `server.js` |
| `ethertrack-frontend/package.json` | React CRA with craco |

### TypeScript Configuration
| File | Target |
|------|--------|
| `ethertrack-backend/tsconfig.json` | ES2020, NodeNext, strict |
| `ethertrack-frontend/tsconfig.json` | Not found (no tsconfig.json in frontend root) |
| `ethertrack-frontend/tsconfig.e2e.json` | E2E test config |

### Test Configuration
| File | Scope |
|------|-------|
| `ethertrack-backend/jest.config.js` | Legacy unit tests (routes, services, lib, middleware) |
| `ethertrack-backend/jest.config.test.mjs` | **ACTIVE** — Multi-project (unit, integration, concurrency, failure-injection, e2e) |
| `ethertrack-backend/jest.config.e2e.mjs` | E2E config |
| `ethertrack-backend/jest.setup.js` | Global mocks (email, ipfs, blockchain, pool, cache) |
| `ethertrack-backend/__mocks__/pool.js` | Database pool mock |
| `ethertrack-frontend/jest.config.js` | Frontend unit tests |
| `ethertrack-frontend/playwright.config.ts` | E2E tests |

### Database Migrations
| Directory | Count | Notes |
|-----------|-------|-------|
| `supabase/migrations/` | 3 | Base schema, financial tables, reconciliation |
| `ethertrack-backend/db/migrations/` | 93 | Numbered 001-093 + dated migrations |

---

## 3. Runtime Architecture Verification

### Active Backend Runtime: `server.js` (Confirmed)

**Evidence:**
- `package.json` main: `"server.js"`
- Start scripts: `"start": "cross-env TS_NODE_TRANSPILE_ONLY=1 node --max-old-space-size=350 -r tsx server.js"`
- 964-line CommonJS Express application
- All 70+ routes mounted via `app.use()`
- Middleware stack: CORS, Helmet, RateLimit, CookieParser, CSRF, Authenticate, RBAC

### Inactive: `src/app.ts`

**Evidence:**
- TypeScript file with different architecture (SettlementEngine, ListingService, TradeService, etc.)
- Never `require()`d or `import`ed by `server.js`
- Exports service getters for route handlers that don't exist in server.js
- `initializeServices()` never called from runtime

### Router Mounting (from server.js)

```javascript
// Core Emissions Routes
// app.use('/api/emissions', emissionRoutes);  // LINE 650: COMMENTED OUT — "Temporarily disabled - missing factorResolutionService"
app.use('/api/emissions/calculate', emissionCalculationRoutes);  // MOUNTED

// BRSR Routes
app.use('/api/brsr', brsrRoutes);
app.use('/api/brsr', brsrDataRoutes);  // Same base path, no collision

// Organisation & User
app.use('/api/org', orgRoutes);
app.use('/api/user', userRoutes);
app.use('/api/auth', authRoutes);

// Carbon Credit Marketplace
app.use('/api/portfolio', portfolioRoutes);
app.use('/api/trades', tradeRoutes);
app.use('/api/market', marketRoutes);
app.use('/api/wallet', walletRoutes);
```

### Middleware Stack (server.js lines 298-541)

1. CORS — allowlist origins
2. Helmet — CSP, HSTS
3. RateLimit — per-endpoint limits
4. CookieParser — signed cookies
5. CSRF — double-submit cookie (X-CSRF-Token header)
6. Authenticate — JWT/Firebase + Redis cache
7. Feature flags — blockchain, INR-only mode
8. Request/response logging

---

## 4. Test Infrastructure

### Backend Test Structure

| Directory | Tests | Framework |
|-----------|-------|-----------|
| `__tests__/lib/` | 2 | Jest |
| `__tests__/services/` | 3 | Jest |
| `__tests__/integration/` | 1 | Jest |
| `src/tests/unit/` | 8 | Jest (ts-jest) |
| `src/tests/integration/` | 3 | Jest (ts-jest) |
| `src/tests/concurrency/` | 1 | Jest (ts-jest) |
| `src/tests/failure-injection/` | 1 | Jest (ts-jest) |
| `src/tests/e2e/` | 2 | Jest (ts-jest) |
| `e2e/` | 20 | Jest (supertest) |

### Test Dependencies

| Requirement | Status |
|-------------|--------|
| PostgreSQL/Supabase | Required — integration, e2e, workflow tests |
| Redis | Optional — user cache in auth middleware |
| External APIs | Required — Razorpay, Firebase, blockchain RPC |
| Blockchain RPC | Required — settlement, chain logger tests |

### Environment Variables

**Required for tests (from jest.setup.js):**
- `.env.test` — loaded via dotenv
- `JWT_SECRET`, `JWT_REFRESH_SECRET` — auth
- `DATABASE_URL` — DB connection
- `FIREBASE_PROJECT_ID` — Firebase auth
- `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` — payments
- `RESEND_API_KEY` — email

---

## 5. Uncommitted Work Preservation

**Status:** All modified, deleted, and untracked files preserved. No `git reset`, `git clean`, `git checkout`, or `git restore` commands executed.

**Risk Areas:**
- 37 modified tracked files may contain WIP changes
- 6 deleted migration files (081_*) — may affect migration sequence
- 1 deleted migration (audit_hardening_indexes_and_rls.sql) from supabase
- 100+ untracked files including debug scripts, fix scripts, test files

---

## 6. Summary

| Item | Status |
|------|--------|
| Git baseline documented | ✅ |
| Active runtime verified | ✅ (`server.js`) |
| Inactive code identified | ✅ (`src/app.ts`) |
| Test infrastructure mapped | ✅ |
| Environment separation needs | ⚠️ Tests use shared/production DB |
| Router `/api/emissions` status | ❌ Disabled in `server.js:650` |
| TypeScript compilation | ❌ 100+ errors (backend) |
| Test execution baseline | ⚠️ 7 failed / 14 passed suites |

**Next:** Phase B — Test Infrastructure Discovery