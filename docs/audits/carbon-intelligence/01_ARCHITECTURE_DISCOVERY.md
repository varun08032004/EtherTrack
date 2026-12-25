# Architecture Discovery Report

**Audit Date:** 1 December 2026  
**Product:** EtherTrack Carbon Intelligence  
**Phase:** 1 — Repository and Architecture Discovery

---

## 1. Executive Summary

EtherTrack is a hybrid application combining a **carbon credit marketplace** (blockchain/INR trading) with **Carbon Intelligence** (emissions accounting, BRSR reporting). The codebase reveals two partially overlapping product lines sharing the same backend and database.

**Runtime Entry Point:** `server.js` (CommonJS Express) — NOT `src/app.ts` (TypeScript, unused in production)  
**Frontend:** React 18 (CRA) with lazy-loaded routes, MUI components  
**Database:** PostgreSQL (Supabase) with extensive migration history  
**Authentication:** JWT + Firebase hybrid, cookie-based sessions, CSRF double-submit  

---

## 2. Backend Architecture

### 2.1 Runtime Entry Point

| File | Status | Notes |
|------|--------|-------|
| `server.js` | **ACTIVE** | 964 lines, Express app, all routes mounted here |
| `src/app.ts` | **UNUSED** | TypeScript service initialization, never imported by server.js |

**Key Finding:** `src/app.ts` defines a completely different service architecture (SettlementEngine, ListingService, TradeService, etc.) that is **not used** by the running application. The actual runtime uses `server.js` with CommonJS `require()` imports.

### 2.2 Route Mounting (from server.js)

```javascript
// Core Emissions Routes
app.use('/api/emissions', emissionRoutes);        // LINE 650: COMMENTED OUT — "Temporarily disabled - missing factorResolutionService"
app.use('/api/emissions/calculate', emissionCalculationRoutes);  // MOUNTED at /api/emissions/calculate

// BRSR Routes
app.use('/api/brsr', brsrRoutes);                 // Environmental data
app.use('/api/brsr', brsrDataRoutes);             // Section A/B/Principles — mounted same base path, no collision

// Organisation & User
app.use('/api/org', orgRoutes);
app.use('/api/user', userRoutes);
app.use('/api/auth', authRoutes);

// Reporting
app.use('/api/reports', reportRoutes);

// Emission Factors
app.use('/api/emissions/factors', emissionFactorsRoutes);  // Mounted via emissionCalculation.js line 207

// Carbon Credit Marketplace (separate product line)
app.use('/api/portfolio', portfolioRoutes);
app.use('/api/trades', tradeRoutes);
app.use('/api/market', marketRoutes);
app.use('/api/wallet', walletRoutes);
```

**Critical Gap:** `/api/emissions` route (emissions.js) is **commented out** in server.js with reason: "Temporarily disabled - missing factorResolutionService". The active emission endpoints are:
- `/api/emissions/calculate` (emissionCalculation.js)
- `/api/emissions/factors` (emissionFactors.js)
- `/api/emissions/import` (emissions.js — but the whole router is disabled!)

### 2.3 Middleware Stack

| Middleware | Purpose | Status |
|------------|---------|--------|
| `cors` | Origin allowlist (localhost:3000, ethertrackapp.vercel.app, app.ethertrack.in) | Active |
| `helmet` | CSP, HSTS, security headers | Active |
| `rateLimit` | Per-endpoint limits (auth: 20/15min, emissions/log: 30/min, bulk: 10/hr) | Active |
| `cookieParser` | Signed cookies with COOKIE_SECRET | Active |
| `csrfProtect` | Double-submit cookie (X-CSRF-Token header) | Active |
| `authenticate` | JWT/Firebase token validation, Redis user cache | Active |
| `requirePlan` | Plan gating (Free/Starter/Growth/Corporate) | Active |
| `rbac` | Role-based access control (owner/admin/manager/viewer/auditor) | Active |

### 2.4 Services (Active in server.js require chain)

| Service | File | Purpose |
|---------|------|---------|
| `blockchain` | services/blockchain.js | Polygon/Sepolia listeners, contract interaction |
| `creditLedger` | services/creditLedger.js | Double-entry credit accounting |
| `chainLogger` | services/chainLogger.js | On-chain trade logging |
| `feeOperations` | services/feeOperations.js | Platform fee sweep |
| `priceFeedService` | services/priceFeedService.js | CCC price polling |
| `scheduler` | services/scheduler.js | Background jobs |
| `socketServer` | services/socketServer.js | SSE/WebSocket |
| `dataRetention` | services/dataRetention.js | GDPR/DPDP deletion cron |
| `pdfQueue` | services/pdfQueue.js | Puppeteer PDF generation queue |
| `email` | services/email/ | Email worker (Resend) |

---

## 3. Frontend Architecture

### 3.1 Application Entry

**File:** `ethertrack-frontend/src/App.js` (808 lines)

**Key Patterns:**
- Lazy-loaded routes via `React.lazy()` + `<Suspense>`
- Plan gating via `<PlanGate requiredPlan="growth">` component
- KYC gating via `<KYCGate>` component
- Auth context provides: `isAuthenticated`, `dbUser`, `kycCompleted`, `planSelected`
- Sentry error boundary at root

### 3.2 Carbon Intelligence Routes (from App.js)

| Route | Component | Plan Gate | KYC Gate |
|-------|-----------|-----------|----------|
| `/emission-tracking` | `EmissionTracking` | Growth | Yes |
| `/emission-wizard` | `EmissionWizard` | Growth | Yes |
| `/mrv` | `MRVDashboard` | Growth | Yes |
| `/compliance` | `ComplianceDashboard` | Corporate | Yes |

### 3.3 Key Frontend Components (Carbon Intelligence)

| Component | Size | Purpose |
|-----------|------|---------|
| `EmissionTracking.js` | 135 KB | Main dashboard — tabs: Overview, Data & Ledger, Analysis, BRSR, Targets, Supply Chain |
| `EmissionLogHub.js` | 150 lines | 4 ingestion pathways: Manual, AI Parser, CSV/Excel, ERP Sync |
| `GHGLedger.js` | 678 lines | Immutable ledger view with approval_state filter, bulk delete, audit chain |
| `EmissionWizard.js` | 597 lines | 4-step wizard: Methodology → Category → Input → Review |
| `EmissionAnalytics.js` | 23 KB | Charts, trends, intensity metrics |
| `BRSRDisclosures.js` | 22 KB | Section A/B, Principles P1-P9, Environmental P6 |
| `EmissionLineage.js` | 20 KB | Source-to-number traceability |
| `MakerChecker.js` | emission-log/ | Draft → Submitted → Reviewed → Approved → Locked workflow |

### 3.4 State Management

| Context | Purpose |
|---------|---------|
| `AuthContext` | User session, dbUser, KYC, plan |
| `PortfolioContext` | Carbon credit portfolio (marketplace) |
| `NotificationContext` | Toast notifications (notistack) |
| `rbac.js` | Client-side permission checks (mirrors backend) |

### 3.5 API Client

**File:** `ethertrack-frontend/src/services/api.js` (847 lines)

**Features:**
- CSRF token auto-fetch (`/api/auth/csrf`) with in-memory cache
- Automatic token refresh on 401
- 403 → clears CSRF cache, retries once
- `apiFetchMultipart` for file uploads
- `emissionsAPI` namespace with: `logActivity`, `bulkImport`, `importFile`, `previewImport`, `getActivities`, `getSummary`, `getProfile`, `exportLedger`, `calculateEmissions`, `getFactors`, `getCategories`

---

## 4. Database Architecture

### 4.1 Migration History (Supabase)

| Migration | Date | Purpose |
|-----------|------|---------|
| `20260101000000_base_schema.sql` | Base | Users, orgs, projects, batches, KYC, ledger |
| `20260809141054_add_missing_financial_tables.sql` | Aug 2026 | Trades, wallet_transactions, platform_fees, credit_ledger |
| `20260810080922_complete_reconciliation_jobs.sql` | Aug 2026 | Reconciliation framework |

**Backend migrations (ethertrack-backend/db/migrations/)**: 93+ migrations covering:
- 013: emission_factors
- 014: emission_calculations
- 015: mrv_workflow
- 029: organizations_hierarchy (orgs, business_units, closure tables)
- 030: facilities_assets_sources
- 031: reporting_periods_base_years
- 032: activity_data_enhancements
- 041: calculation_persistence_immutability
- 053: india_emission_factors (CEA 2024, India-specific)
- 059: file_ingestion_jobs
- 060: ghg_ledger (authoritative immutable ledger)
- 066: authoritative_ledger_contract
- 082: brsr_metric_registry
- 089: auditor_comments_and_evidence_tables

### 4.2 Core Carbon Intelligence Tables

| Table | Purpose | Key Features |
|-------|---------|--------------|
| `organizations` | Parent companies, consolidation approach | equity_share / financial_control / operational_control |
| `business_units` | Subsidiaries, divisions | Nested hierarchy, closure table |
| `facilities` | Physical sites (plants, offices) | Linked to BU, emission sources |
| `emission_sources` | Assets within facilities | Generators, boilers, vehicles |
| `reporting_periods` | Fiscal periods, base year | Open/closed/locked states |
| `emission_factors` | Factor library with versioning | Source, geography, effective dates, uncertainty |
| `emission_factor_versions` | Immutable factor versions | Pinning for historical accuracy |
| `activity_categories` | GHG Protocol / ISO / BRSR / PAT / CCTS categories | Template-driven, required fields, unit options |
| `methodology_templates` | Reporting frameworks | GHG_PROTOCOL_CORPORATE, ISO_14064_1, BRSR_CORE, PAT, CCTS |
| `emission_calculations` | Calculation records | Input hash, calculation hash, engine version, formula version |
| `ghg_ledger` | **Authoritative immutable ledger** | Trigger-enforced immutability, state machine (POSTED/REVERSED/SUPERSEDED) |
| `file_ingestion_jobs` | CSV/Excel/AI import tracking | Status, row counts, sheet mapping |
| `brsr_metrics` | BRSR Core metric registry | SEBI applicability, factor mapping, auto-compute logic |
| `brsr_metric_values` | Reported values per org/period | Data quality tier, approval workflow |
| `value_chain_partners` | Supplier/customer registry | Scope 3 categories, materiality scoring |

### 4.3 GHG Ledger Immutability (Migration 060)

```sql
-- Trigger prevents ANY mutation of POSTED entries
CREATE TRIGGER trg_prevent_ghg_ledger_mutation
BEFORE UPDATE OR DELETE ON ghg_ledger
FOR EACH ROW EXECUTE FUNCTION prevent_ghg_ledger_mutation();

-- State transitions: POSTED → REVERSED | SUPERSEDED (with reason required)
-- REVERSED/SUPERSEDED are terminal states
```

### 4.4 Row-Level Security (RLS)

Enabled on all financial and emissions tables. Policies use:
- `auth.uid()` for user-scoped access
- `current_setting('app.current_user_id', true)` for backend service access
- Organization scoping via `org_id` column

---

## 5. Authentication & Authorization Flow

```
Request → CORS → Helmet → RateLimit → CookieParser → CSRF → Authenticate
                                                         ↓
                                              JWT/Firebase verify
                                                         ↓
                                              Redis cache / DB lookup
                                                         ↓
                                              req.user = { id, org_id, team_role, role, subscription_plan, ... }
                                                         ↓
                                              Route handler → RBAC check → Service → DB
```

**RBAC Permission Matrix (middleware/rbac.js):**

| Permission | Owner | Admin | Manager | Auditor | Viewer |
|------------|-------|-------|---------|---------|--------|
| emissions:read | ✓ | ✓ | ✓ | ✓ | ✓ |
| emissions:write | ✓ | ✓ | ✓ | ✗ | ✗ |
| emissions:delete | ✓ | ✓ | ✗ | ✗ | ✗ |
| emissions:export | ✓ | ✓ | ✓ | ✓ | ✗ |
| reports:generate | ✓ | ✓ | ✓ | ✗ | ✗ |
| org:billing | ✓ | ✗ | ✗ | ✗ | ✗ |
| team:invite | ✓ | ✓ | ✗ | ✗ | ✗ |

---

## 6. Technology Stack Summary

| Layer | Technology | Version/Notes |
|-------|------------|---------------|
| Runtime | Node.js | v25.2.1 (test env) |
| Backend Framework | Express | CommonJS (`server.js`) |
| Frontend Framework | React | 18, CRA, lazy routes |
| Database | PostgreSQL | Supabase, uuid-ossp, pgcrypto |
| ORM/Query | pg (node-postgres) | Raw SQL via `safeQuery()` |
| Auth | JWT + Firebase | HS256, cookie sessions |
| Caching | Redis | Optional user cache, session store |
| Background Jobs | node-cron | Settlement, chain logger, backup, retention |
| PDF Generation | Puppeteer + pdf-lib | Queue-based, metadata injection |
| AI/ML | Custom TS services | Two-pass extraction, semantic classification |
| Testing | Jest | 129 passing, 82 failing (see test results) |
| TypeScript | 4.9.5 (frontend), 5.x (backend src/) | **Backend src/ has 100+ TS errors** |

---

## 7. Architecture Diagram (Mermaid)

```mermaid
graph TB
    subgraph "Client"
        FE[React 18 Frontend\nethertrack-frontend/]
        FE -->|HTTPS/WSS| API
    end

    subgraph "API Gateway\nserver.js (Express)"
        API[/api/*\nCORS, Helmet, RateLimit, CSRF]
        API --> AUTH[authenticate middleware\nJWT/Firebase + Redis cache]
        AUTH --> RBAC[rbac middleware\norg_members team_role]
    end

    subgraph "Route Modules (CommonJS)"
        R_EMIS[emissions.js\nDISABLED in server.js]
        R_CALC[emissionCalculation.js\n/api/emissions/calculate]
        R_FACT[emissionFactors.js\n/api/emissions/factors]
        R_BRSR[brsr.js + brsrDataRoutes.js\n/api/brsr]
        R_ORG[org.js\n/api/org]
        R_AUTH[auth.js\n/api/auth]
        R_REPT[reports.js\n/api/reports]
        R_PORT[portfolio.js\n/api/portfolio]
    end

    subgraph "Services (Required by Routes)"
        S_CALC[CalculationEngine.ts\nFactorResolutionService.ts]
        S_GHG[GHGLedgerService.ts\nImmutable ledger posting]
        S_NORM[ActivityNormalizationEngine.ts]
        S_INGEST[IngestionEngine.ts\nManualEntryAdapter, FileImportAdapter]
        S_AI[AIExtractionOrchestrator.ts\nTwoPassExtractor]
        S_UNIT[UnitConversionService.ts\nCompoundUnitService.ts]
        S_PDF[pdfQueue + Puppeteer]
        S_BLK[blockchain.js\nPolygon/Sepolia]
    end

    subgraph "Database (PostgreSQL/Supabase)"
        DB[(PostgreSQL)]
        DB --> T_ORG[organizations, business_units]
        DB --> T_FAC[facilities, emission_sources]
        DB --> T_EF[emission_factors, versions]
        DB --> T_CAT[activity_categories, methodology_templates]
        DB --> T_CALC[emission_calculations]
        DB --> T_LEDGER[ghg_ledger\nIMMUTABLE via trigger]
        DB --> T_INGEST[file_ingestion_jobs]
        DB --> T_BRSR[brsr_metrics, values]
        DB --> T_VCP[value_chain_partners]
        DB --> T_FIN[trades, wallet_transactions, credit_ledger]
    end

    R_CALC --> S_CALC
    R_FACT --> S_CALC
    R_EMIS -.->|DISABLED| S_INGEST
    R_BRSR --> DB
    R_REPT --> S_PDF
    S_CALC --> S_GHG
    S_CALC --> S_NORM
    S_CALC --> S_AI
    S_INGEST --> S_NORM
    S_INGEST --> S_CALC
    S_AI --> S_NORM
    S_NORM --> DB
    S_GHG --> DB
    S_PDF --> DB
```

---

## 8. Critical Architectural Findings

| # | Finding | Severity | Evidence |
|---|---------|----------|----------|
| 1 | **Main emissions router disabled** | Critical | `server.js:650` — `// app.use('/api/emissions', emissionRoutes);` |
| 2 | **TypeScript src/ unused in runtime** | High | `src/app.ts` defines SettlementEngine etc. but `server.js` uses CommonJS services |
| 3 | **100+ TypeScript compilation errors** | High | `npx tsc --noEmit` fails in `src/services/compliance/`, `src/services/facilityResolutionService.ts`, etc. |
| 4 | **Duplicate service implementations** | Medium | `emissionCalculationEngine.js` (JS) vs `CalculationEngine.ts` (TS), `emissionFactorLibrary.js` vs `.ts` |
| 5 | **RLS policies reference `auth.uid()`** | Medium | But backend uses JWT cookies, not Supabase Auth — `current_setting('app.current_user_id')` used instead |
| 6 | **Frontend PlanGate duplicates backend requirePlan** | Low | Both enforce Growth plan for `/emission-tracking` |
| 7 | **No API versioning** | Low | All routes under `/api/` without version prefix |
| 8 | **SSE endpoint at `/api/emissions/stream`** | Medium | In `emissions.js` but router disabled — real-time updates won't work |

---

## 9. Unknowns Requiring Verification

| Area | Question | Status |
|------|----------|--------|
| Database | Are all 93+ backend migrations applied to Supabase? | NOT VERIFIED |
| Runtime | Does `server.js` actually start without errors? | NOT VERIFIED |
| Emissions | Can `/api/emissions/calculate` be called without the main router? | NOT VERIFIED |
| AI Extraction | Does `AIExtractionOrchestrator` call real LLM or mock? | NOT VERIFIED |
| Factor Resolution | Is `CachedFactorResolutionService` warming cache on startup? | NOT VERIFIED |
| BRSR | Does `assembleBrsrPayload` produce valid SEBI format? | NOT VERIFIED |
| GHG Ledger | Does `post_calculation_to_ghg_ledger` function exist in DB? | NOT VERIFIED |
| Tenant Isolation | Do RLS policies actually prevent cross-org access via API? | NOT VERIFIED |

---

*End of Architecture Discovery Report*