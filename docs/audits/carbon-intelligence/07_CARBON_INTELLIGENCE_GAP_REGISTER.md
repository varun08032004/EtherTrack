# Carbon Intelligence Gap Register

**Audit Date:** 1 December 2026  
**Product:** EtherTrack Carbon Intelligence  
**Phase:** 7 — Prioritised Gap Register

---

## Gap Register

| ID | Module | Description | Evidence | Severity | Business Impact | Recommended Resolution | Dependencies | Est. Complexity | Priority | Acceptance Criteria |
|----|--------|-------------|----------|----------|-----------------|------------------------|--------------|-----------------|----------|---------------------|
| GAP-001 | Emissions API | Main `/api/emissions` router disabled in `server.js:650` | `server.js` line 650: `// app.use('/api/emissions', emissionRoutes);` | **Critical** | All manual entry, bulk, import, SSE endpoints unavailable | Uncomment line 650, verify `factorResolutionService` import works | `factorResolutionService.ts` compiles | Low (1 day) | P0 | `GET /api/emissions/activities`, `POST /api/emissions/log`, `POST /api/emissions/bulk`, `GET /api/emissions/stream` all return 200 |
| GAP-002 | Test Environment | No isolated test database; tests use production/shared DB | 82 failing tests, many `JWT_REFRESH_SECRET`, `RESEND_API_KEY` missing | **Critical** | Cannot run CI/CD, cannot verify changes, tests pollute prod data | Provision test Supabase project; add `.env.test`; configure GitHub Actions | Supabase project, GitHub Actions | Medium (1 week) | P0 | `npm test` passes in CI against test DB |
| GAP-003 | RLS Backend Setting | `current_setting('app.current_user_id')` used in RLS but not verified set per request | All RLS policies use `current_setting('app.current_user_id', true)` | **Critical** | Backend queries may return empty (policy denies) or leak data | Add middleware to set `app.current_user_id` from `req.user.id` on every request | `middleware/auth.js` | Low (2 days) | P0 | `EXPLAIN ANALYZE` shows RLS policies using correct user_id |
| GAP-004 | CI/CD Pipeline | No automated build/test/deploy | Manual `node server.js`, `npm run build` | **High** | Deploy errors, no staging, no rollback | GitHub Actions: lint → test → build → deploy staging → manual prod | GitHub repo, staging env | Medium (1 week) | P1 | Push to main → staging deployed automatically |
| GAP-005 | Staging Environment | No staging; deploy straight to production | `vercel.json`, `docker-compose.yml` but no staging deploy | **High** | No pre-prod verification, customer-facing bugs | Deploy staging to separate Vercel + Supabase project | Staging Supabase, Vercel project | Medium (1 week) | P1 | `staging.ethertrack.in` accessible, isolated data |
| GAP-006 | Facility Access Control | Any org member sees all facilities' emissions | `emissions.js:81` only checks `org_id`, no facility-level RBAC | **High** | Data leakage between facilities, compliance risk | Add `facility_members` table + `emissions:facility` permission + RBAC check | `rbac.js`, `organizations_hierarchy` | Medium (1 week) | P1 | User with facility A access cannot see facility B data |
| GAP-007 | Market-Based Scope 2 Backend | Market-based factors (REC, PPA, Green Tariff) only in frontend | `EmissionTracking.js:148-151` vs DB has none | **High** | Corporate customers cannot validate market-based claims | Add `contractual_instruments` table + API + validation in `CalculationEngine` | `emissionFactorLibrary.ts`, `CalculationEngine.ts` | Medium (1 week) | P1 | `POST /api/emissions/calculate` with `method='market'` validates instrument |
| GAP-008 | Penetration Testing | Never performed | No pen test report, no SAST/DAST | **High** | Unknown vulnerabilities in production | Schedule external pen test (OWASP ASVS L2); run SAST in CI | Budget, vendor | High (2 weeks) | P1 | Pen test report with 0 critical, <5 high findings |
| GAP-009 | Migration Rollback | No down migrations; failed migration = manual fix | 93 migration files, no `down` scripts | **Medium** | Deployment failure = hours downtime | Write down migrations for last 10; test rollback in staging | Migration files | Medium (1 week) | P1 | `npm run migrate:down` reverts last migration cleanly |
| GAP-010 | Backup/Restore Testing | Daily cron exists but never restored | `scripts/backup-cron.js` not reviewed, no restore drills | **Medium** | Data loss unrecoverable in disaster | Document restore procedure; quarterly restore test to staging | Backup script, staging DB | Low (1 week) | P1 | Restore from backup → staging DB matches production schema+data |
| GAP-011 | Incident Response Plan | Only secret rotation runbook exists | `PRODUCTION_SECRET_ROTATION_RUNBOOK.md` only | **Medium** | Slow response to breach/outage | Document runbooks for: DB failure, credential leak, data corruption, API outage | Runbook template | Low (1 week) | P1 | Runbook exists for top 5 scenarios, tested in tabletop |
| GAP-012 | Frontend/Backend Factor Mismatch | Frontend uses tCO2/unit (e.g., 2.68), backend uses 0.00268 | `EmissionTracking.js:130` vs `053_india_emission_factors.sql:65` | **High** | Wrong calculations if frontend used standalone | Standardize on tCO2/unit in both; add unit conversion in frontend | `EmissionTracking.js`, `emissionFactorLibrary.ts` | Low (2 days) | P0 | Factor values identical in frontend EF object and backend DB |
| GAP-013 | Reconciliation Not Scheduled | `ghg_ledger_reconciliation` view exists but no cron | Migration 060:372, no job calls it | **Medium** | Silent drift between calculations and ledger | Add daily cron calling reconciliation view; alert on mismatches | `cron/jobs.js`, `ghgLedgerService.ts` | Low (1 day) | P2 | Daily log shows reconciliation results; alerts on >0 mismatches |
| GAP-014 | Documentation | Zero user/admin/API documentation | No `.md` guides in repo except legal | **Medium** | Customers cannot self-serve; support burden high | Write: User Guide, Admin Guide, API Reference, Factor Docs, Import Guide | Technical writer | High (2 weeks) | P1 | All 5 guides published, searchable, versioned |
| GAP-015 | Scope 3 Supplier Portal | UI exists (`SupplierPortal.jsx`) but no backend API | `SupplierPortal.js` 20KB, no `/api/suppliers/submit` route | **Medium** | Cannot collect primary Scope 3 data | Build supplier submission API + invitation flow + data review | `value_chain_partners`, `brsr_metrics` | High (2 weeks) | P2 | Supplier can submit data → appears in buyer's Scope 3 |
| GAP-016 | AI Cost Controls | No logging, budgets, rate limits on AI extraction | `extractionOrchestrator.ts` calls `aiModelGateway` — no metrics | **Medium** | Unbounded AI spend in production | Add `ai_usage_log` table + daily budget + per-org rate limit | `ai/modelGateway.mts`, `extractionOrchestrator.ts` | Medium (1 week) | P2 | Dashboard shows AI tokens/cost per org per day; alerts at 80% budget |
| GAP-017 | Automated Secret Rotation | Manual only; `.env` files in repo (gitignored) | `.env`, `.env.example` present; runbook manual | **Medium** | Credential leak = hours to rotate all | Integrate HashiCorp Vault or AWS Secrets Manager | Infra, Vault/AWS | High (2 weeks) | P2 | Secrets rotated every 90 days automatically |
| GAP-018 | CSP Report URI | No violation reporting endpoint | `server.js:444` CSP lacks `report-uri` | **Low** | CSP violations invisible | Add `/api/security/csp-report` endpoint + logging | `server.js`, `routes/security.js` | Low (1 day) | P3 | CSP violations logged in Sentry |
| GAP-019 | Unsafe Inline Styles | `unsafe-inline` in `styleSrc` CSP | `server.js:448` | **Low** | XSS risk if style injection possible | Move all inline styles to CSS classes or use nonces | Frontend components | Medium (1 week) | P3 | CSP passes `style-src` without `unsafe-inline` |
| GAP-020 | Debug Files in Production | 100+ test/debug files in backend root | `ethertrack-backend/` root: `check-*.js`, `debug-*.js`, `fix-*.js` | **Low** | Confusion, potential info leak | Move to `scripts/debug/` or separate repo; `.gitignore` | File reorganization | Low (1 day) | P3 | Backend root contains only `server.js`, `package.json`, `src/`, `routes/`, `services/`, `db/`, `migrations/` |
| GAP-021 | Consolidation Boundary UI | Backend service exists (`consolidationBoundaryService.ts`) but no UI | `consolidationBoundaryService.ts`, `MultiEntity.js` partial | **Medium** | Multi-entity customers cannot configure boundaries | Add boundary configuration to `MultiEntity` + API endpoints | `organizations_hierarchy`, `MultiEntity.js` | Medium (1 week) | P2 | Org admin can set equity/financial/operational control per BU |
| GAP-022 | Historical Boundary Changes | `organizations.consolidation_approach_id` not versioned | No history table for boundary changes | **Medium** | Prior year reports invalid if boundary changes | Add `consolidation_boundary_history` table + versioning | `organizations`, `reporting_periods` | Medium (1 week) | P2 | Report for FY 2025 uses FY 2025 boundary, not current |
| GAP-023 | Emission Factor Register Export | No export of factor library for auditors | `emission_factors` table only | **Low** | Auditors cannot verify factor sources | Add `GET /api/emissions/factors/export` (CSV/Excel/PDF) | `emissionFactors.js`, `reports.js` | Low (2 days) | P3 | Export includes all factors with source, version, GWP, uncertainty |
| GAP-024 | Evidence Register for Activities | No central evidence repository for emission records | `emission_activities` has `source` but no file links | **Medium** | Audit trail incomplete | Add `activity_evidence` table + upload in `ManualEntry`/`CSVImport` | `emission_activities`, `file_ingestion_jobs` | Medium (1 week) | P2 | Every ledger entry links to source document |
| GAP-025 | Data Completeness Reports | No report showing missing data by facility/period | `EmissionTracking` shows pending approvals only | **Medium** | Cannot prove completeness for assurance | Add completeness dashboard: expected vs actual by facility/period/category | `reporting_periods`, `facilities`, `activity_categories` | Medium (1 week) | P2 | Report shows % complete per facility per month |
| GAP-026 | Production-Based Intensity | No production data table; intensity per Cr/employee/sqft only | `EmissionTracking.js:900` uses profile fields only | **Medium** | Manufacturing customers need output-based intensity | Add `production_records` table + intensity per unit output | `facilities`, `reporting_periods` | Medium (1 week) | P2 | Intensity = tCO2e / tonnes produced |
| GAP-027 | IFRS S1/S2 / Full CDP/TCFD/GRI | Templates exist but not implemented | `ReportPDF.js` has templates only | **Low** | Cannot meet emerging regulations | Implement full CDP/TCFD/GRI/IFRS templates + data mapping | `brsr_metrics`, `reports.js` | High (3 weeks) | P3 | CDP questionnaire pre-filled from platform data |
| GAP-028 | Independent Calculation Validation | No reference tests (e.g., "1000 L diesel = 2.68 tCO2e") | No test compares engine output to known values | **Medium** | Regression risk in calculations | Add `calculation-reference.test.ts` with 50+ reference cases | `CalculationEngine.ts`, `decimal.js` | Medium (1 week) | P1 | CI fails if any reference calculation deviates >0.01% |
| GAP-029 | Biogenic CO2 Separation | Biomass factor exists but not separated in Scope 1 | `FUEL_BIOMASS_IPCC_2006` factor, no biogenic flag | **Medium** | Scope 1 overstated for biomass users | Add `is_biogenic` flag to factors + separate reporting | `emission_factors`, `ghg_ledger`, `reports.js` | Medium (1 week) | P2 | Scope 1 report shows fossil vs biogenic CO2 |
| GAP-030 | GWP Basis Consistency | Mixed AR4 (IPCC 2006) and AR6 (DEFRA 2024, CEA) | `factorResolutionService.ts:726` returns AR4 for IPCC 2006 | **Low** | Inconsistent CO2e across factors | Standardize on AR6 GWP100 for all; reseed IPCC factors | `emissionFactorLibrary.ts`, `053_india_emission_factors.sql` | Medium (1 week) | P2 | All factors show `factor_gwp_basis = 'IPCC AR6 GWP100'` |

---

## Summary by Priority

| Priority | Count | Description |
|----------|-------|-------------|
| **P0** | 3 | Must fix before any pilot: GAP-001, GAP-002, GAP-012 |
| **P1** | 8 | Must fix before commercial launch: GAP-003, GAP-004, GAP-005, GAP-006, GAP-007, GAP-008, GAP-014, GAP-028 |
| **P2** | 11 | Should fix for production maturity: GAP-009, GAP-010, GAP-011, GAP-013, GAP-015, GAP-016, GAP-017, GAP-021, GAP-022, GAP-024, GAP-025, GAP-026, GAP-029 |
| **P3** | 6 | Nice to have: GAP-018, GAP-019, GAP-020, GAP-023, GAP-027, GAP-030 |

**Total: 28 gaps**

---

## Dependency Graph (Critical Path)

```
GAP-002 (Test Env) 
    → GAP-004 (CI/CD) 
        → GAP-005 (Staging)
            → GAP-008 (Pen Test)
            → GAP-009 (Migration Rollback Test)
            → GAP-010 (Backup Restore Test)
            → GAP-028 (Reference Tests in CI)

GAP-001 (Emissions Router) 
    → GAP-003 (RLS Setting) 
        → GAP-006 (Facility RBAC)
            → GAP-007 (Market-Based Scope 2)

GAP-012 (Factor Mismatch) [Independent]

GAP-014 (Documentation) [Parallel, can start anytime]
```

---

*End of Gap Register*