# Current State — EtherTrack Emissions Platform

## Repository Structure

```
EtherTrack/
├── ethertrack-backend/          # Node.js/Express + TypeScript migration
│   ├── db/
│   │   ├── schema.sql           # Base schema (559 lines)
│   │   └── migrations/          # 28+ migrations (001-033)
│   ├── routes/
│   │   ├── emissions.js         # Main emissions CRUD + SSE
│   │   ├── emissionCalculation.js  # Calculation engine API
│   │   ├── emissions-approval.js   # Maker-Checker workflow
│   │   ├── emissions-lineage.js    # Source-to-number lineage
│   │   ├── brsr.js              # BRSR reporting
│   │   ├── reports.js           # PDF generation (Puppeteer)
│   │   └── ... (50+ other routes)
│   ├── src/
│   │   ├── services/
│   │   │   ├── emissionCalculationEngine.ts
│   │   │   ├── emissionFactorLibrary.ts
│   │   │   ├── cacheStrategy.js
│   │   │   ├── pdfGenerator.js
│   │   │   └── brsrPdfAdapter.js
│   │   └── tests/               # Jest tests (financial invariants only)
│   ├── db/pool.js               # PostgreSQL pool with read replica
│   └── package.json
├── ethertrack-frontend/         # React (CRA + craco)
│   ├── src/
│   │   ├── components/
│   │   │   ├── emission-log/    # ManualEntry, AIParser, CSVImport, GHGLedger
│   │   │   ├── EmissionTracking.js   # Main dashboard (1200+ lines)
│   │   │   └── EmissionAnalytics.js
│   │   ├── services/
│   │   │   ├── emissionValidation.js
│   │   │   └── emissionFactorVersioning.js
│   │   └── hooks/useEmissions.js
│   └── package.json
├── ethertrack-ai/               # FastAPI (Python) - predictions
└── docs/ethertrack-program/     # THIS PROGRAM MEMORY
```

## Database Schema — Emissions-Related Tables

### Base Schema (`schema.sql`)
| Table | Purpose | Status |
|-------|---------|--------|
| `emission_reports` | Legacy summary reports per user/year | LEGACY |
| `audit_log` | General audit log | ACTIVE |

### Migrations — Emissions Tables
| Migration | Tables Created | Status |
|-----------|----------------|--------|
| `013_emission_factors.sql` | `emission_factors`, `emission_factor_versions`, `methodology_templates`, `activity_categories` | ACTIVE |
| `014_emission_calculations.sql` | `emission_calculations`, `emission_bulk_jobs` | ACTIVE |
| `015_mrv_workflow.sql` | `mrv_plans`, `emission_evidence`, `verification_findings`, `emission_verifiers`, `verification_assignments` | ACTIVE |
| `029_compliance_engines.sql` | CBAM, SEC Climate, ISSB, TNFD tables | ACTIVE |
| `031_satellite_mrv.sql` | Satellite, IoT, ZK proofs, MRV verifications | ACTIVE |

### Key Emissions Tables (from routes/emissions.js references)
| Table | Referenced In | Columns |
|-------|---------------|---------|
| `emission_activities` | routes/emissions.js, routes/emissions-approval.js, routes/emissions-lineage.js | id, user_id, org_id, date, activity, quantity, unit, scope, category, factor, co2e, source, verified, notes, ai_audit, approval_state, submitted_by, reviewed_by, approved_by, locked_by, rejection_reason, audit_hash, blockchain_tx, created_at, logged_at |
| `emission_adjustments` | routes/emissions-approval.js, routes/emissions-lineage.js | id, record_id, field, old_val, new_val, reason, adjusted_by, created_at |
| `emission_audit_log` | routes/emissions-approval.js, routes/emissions-lineage.js | record_id, user_id, action, from_state, to_state, comment, created_at |
| `emission_profiles` | routes/emissions.js | user_id, company_name, industry, revenue_cr, employees, base_year, net_zero_year, etc. |
| `brsr_environmental` | routes/brsr.js | user_id, year, energy, water, waste (JSONB) |
| `brsr_section_a` | routes/reports.js | org_id, year, entity, business, workforce, structure, grievance |
| `brsr_section_b` | routes/reports.js | org_id, year, policy_matrix, non_coverage, governance |
| `brsr_principles` | routes/reports.js | org_id, year, principle_id, data |

**Critical Gap**: `emission_activities` table is NOT in base schema or migrations 001-033 — it must exist in Supabase but is not version-controlled in this repo.

---

## API Surface — Emissions Endpoints

### Core Emissions (`/api/emissions`)
| Method | Endpoint | Purpose |
|--------|----------|---------|
| GET | `/my` | User emissions summary |
| GET | `/activities` | List activities with filters |
| POST | `/log` | Log single emission activity |
| POST | `/bulk` | Bulk import (up to 20k records) |
| DELETE | `/activities/:id` | Delete activity |
| POST | `/bulk-delete` | Bulk delete |
| GET | `/summary` | Aggregated summary by scope/month/category |
| GET | `/profile` | Get company profile |
| POST | `/profile` | Save company profile |
| GET | `/stream` | SSE real-time updates |

### Approval Workflow (`/api/emissions`)
| Method | Endpoint | Purpose |
|--------|----------|---------|
| PATCH | `/activities/:id/state` | Transition state (draft→submitted→reviewed→approved→locked) |
| POST | `/activities/:id/adjustment` | Tracked adjustment to locked record |
| GET | `/activities/:id/adjustments` | Adjustment history |

### Lineage (`/api/emissions`)
| Method | Endpoint | Purpose |
|--------|----------|---------|
| GET | `/activities/:id/lineage` | Full provenance chain |
| GET | `/ef-versions` | Emission factor version history |

### Calculation Engine (`/api/emissions/calculate`)
| Method | Endpoint | Purpose |
|--------|----------|---------|
| POST | `/calculate` | Single calculation |
| POST | `/calculate/bulk` | Bulk calculation with job tracking |
| GET | `/calculate/history` | Calculation history |
| POST | `/calculate/recalculate` | Recalculate with updated factor |

### Factors & Methodologies (`/api/emissions`)
| Method | Endpoint | Purpose |
|--------|----------|---------|
| GET | `/factors` | Query emission factors |
| GET | `/factors` (with factorCode) | Get specific factor |
| POST | `/factors/seed` | Seed default factors (admin) |
| GET | `/methodologies/:templateCode` | Get methodology with categories |
| POST | `/validate` | Validate activity data |

### BRSR (`/api/brsr`)
| Method | Endpoint | Purpose |
|--------|----------|---------|
| GET | `/environmental` | Get BRSR environmental data |
| POST | `/environmental` | Save BRSR environmental data |
| GET | `/summary` | BRSR completeness + KPIs |
| GET | `/auto-populate/:year` | Pre-fill from trades + emissions |
| GET | `/esg-summary/:year` | Full CFO dashboard |

### Reports (`/api/reports`)
| Method | Endpoint | Purpose |
|--------|----------|---------|
| POST | `/generate` | Generate PDF (ghg-protocol, brsr, cdp, tcfd, gri) |
| GET | `/health` | Report engine health |

---

## Frontend Emission Components

| Component | Purpose | Key Features |
|-----------|---------|--------------|
| `EmissionTracking.js` | Main dashboard (1200+ lines) | Tab groups, SSE, charts, PDF export, plan gating |
| `EmissionLogHub` | Ingestion hub | Manual, AI Parser, CSV, ERP Sync tabs |
| `ManualEntry` | Manual form | Live preview, validation panel, EF versioning |
| `AIParser` | Document parsing | 12 parsers, Tesseract.js OCR, 11 Indian languages |
| `CSVImport` | Bulk import | Template download, validation, preview |
| `GHGLedger` | Activity table | Filters, bulk delete, chain log, CSV export |
| `MakerChecker` | Approval workflow | State machine, adjustments, notifications |
| `EmissionLineage` | Source-to-number trace | File→user→EF version→approver→blockchain |
| `EmissionAnalytics` | Charts | Monthly trends, intensity, benchmarks |
| `ValidationPanel` | Validation UI | Errors, warnings, overrides, unit fixes |

---

## Calculation Pathways (6 Identified)

| Pathway | Uses Canonical Engine? | Factor Source |
|---------|------------------------|---------------|
| Manual Entry (client preview) | YES (calcWithVersion) | Client EF_VERSIONS |
| Manual Entry (server save) | NO | Hardcoded SERVER_EF map |
| AI Parser | NO | Parent EF map |
| CSV Import | NO | Hardcoded SERVER_EF map |
| Calculation API | YES | EmissionFactorLibrary (DB) |
| Bulk Calculation API | YES | EmissionFactorLibrary (DB) |
| Report Generation | NO | Client-supplied emissions array |

**Critical Finding**: 4 of 6 pathways bypass the versioned calculation engine.

---

## Emission Factor Management

### Database (`emission_factors` table)
- 35+ seeded factors (CEA V20.0, IPCC 2006, DEFRA 2024, BEE PAT)
- Versioning via `emission_factor_versions` table
- Metadata: source, version, geography, sector, effective dates, uncertainty, quality

### Client-Side (`emissionFactorVersioning.js`)
- CEA grid factors: V18 (FY21-22), V19 (FY22-23), V20 (FY23-24)
- DEFRA 2022/2024 for fuels
- `calcWithVersion()` resolves correct version for date

### Server-Side (`emissionFactorLibrary.ts`)
- `getFactorByCode()` resolves by date using effective_from/to
- `calculateCO2e()` used by Calculation API
- **BUG**: `emission_factor_versions` table never read for historical calculations

### Hardcoded Map (`routes/emissions.js:168-181`)
```javascript
const SERVER_EF = {
  'Electricity India Location (kWh)': 0.000727,
  'Diesel (L)': 2.68,
  // ... 13 factors
};
```
Used by `verifyCO2e()` for server-side validation — **diverges from DB seeds**.

---

## Test Coverage

### Existing Tests (Backend)
| Test File | Coverage |
|-----------|----------|
| `FinancialInvariants.test.ts` | Fee calculation, tax, settlement invariants |
| `SettlementEngine.test.ts` | Settlement state machine |
| `ConcurrentSettlement.test.ts` | Concurrency |
| `DatabaseTransactions.test.ts` | Transaction integrity |
| `FailureInjection.test.ts` | Failure scenarios |

### Missing Tests
- ❌ **No emission calculation tests**
- ❌ No factor versioning tests
- ❌ No unit conversion tests
- ❌ No Scope 1/2/3 methodology tests
- ❌ No boundary/aggregation tests
- ❌ No reproducibility tests
- ❌ No uncertainty tests

### Frontend Tests
- Playwright e2e tests (auth, marketplace, security, KYC)
- No emission-specific component tests

---

## Known P0 Defects (Verified)

| # | Defect | Location | Verified |
|---|--------|----------|----------|
| 1 | Multiple calculation pathways (6) | Across frontend/backend | ✅ |
| 2 | Hardcoded SERVER_EF map | `routes/emissions.js:168-181` | ✅ |
| 3 | Factor versioning not enforced | `emissionFactorLibrary.ts:145-153` | ✅ |
| 4 | Historical calculations not reproducible | `emission_factor_versions` unread | ✅ |
| 5 | Unit inconsistency (kg vs t) | `EmissionTracking.js:148-151` | ✅ |
| 6 | No centralized calculation engine | 4 pathways bypass engine | ✅ |

---

## Known P1 Gaps (Verified)

| # | Gap | Evidence |
|---|-----|----------|
| 7 | No organizational boundary model | Single `org_id` only |
| 8 | No facility/asset registry | Missing tables |
| 9 | No operational emission-source registry | Missing tables |
| 10 | Weak Scope 2 market-based | Factors only, no instrument tracking |
| 11 | Weak Scope 3 methodology | Categories only, ~25 factors |
| 12 | No uncertainty propagation | Column exists, unused |
| 13 | Weak base year management | Field only, no recalculation |
| 14 | Evidence not linked to activities | MRV-only link |
| 15 | No M/E/D/A classification | Not implemented |

---

## Technology Stack

| Layer | Technology |
|-------|------------|
| Backend | Node.js 18+, Express, TypeScript (partial), PostgreSQL (Supabase) |
| Frontend | React 18, CRA + craco, Chart.js, react-chartjs-2 |
| Database | PostgreSQL with UUID, JSONB, read replica support |
| Auth | JWT + CSRF, cookie-based, 2FA support |
| PDF | Puppeteer/Chromium + pdf-lib |
| OCR | Tesseract.js (client-side WASM) |
| Blockchain | ethers.js, ERC1155, Sepolia testnet |
| Queue | Bull/Redis (PDF generation only) |
| Observability | OpenTelemetry, Pino, Prometheus |
| Testing | Jest (backend), Playwright (frontend e2e) |

---

## Current Git Baseline

- **Commit**: `10614cae` (2026-08-24) — "24 august before carbon intelligience work started"
- **Branch**: `main` (clean, up to date with origin)
- **Rollback Point**: This commit