# Final Management Summary

**Audit Date:** 1 December 2026  
**Product:** EtherTrack Carbon Intelligence  
**Target:** Controlled production deployment by 30 June 2027

---

## Direct Answers to CTO Questions

### 1. What percentage of the intended Carbon Intelligence functionality is actually implemented?
**68%** — Core engine (calculation, factors, ledger, import pipeline, approval workflow, BRSR data model) is substantially complete. Major gaps: facility management API, supplier portal backend, market-based Scope 2 backend, consolidation UI, ERP/IoT integrations.

### 2. What percentage is functionally verified?
**~15%** — Only unit tests for isolated services pass. No end-to-end tests. Main emissions router disabled. No test environment. Integration tests fail due to missing env vars and DB connectivity.

### 3. What percentage is production-ready?
**35%** — Strong core engine, but no CI/CD, no staging, no pen test, no documentation, no DR testing, no runbooks, security gaps (facility RBAC, RLS unverified).

### 4. Can EtherTrack currently onboard a real manufacturing company?
**NO** — Main emissions router disabled (`server.js:650`). Manual entry, CSV import, AI parsing, approval workflow all return 404. Facility creation has no API. Would need 1-2 weeks of fixes.

### 5. Can EtherTrack currently onboard a real corporate organisation?
**NO** — Same router issue. Additionally: market-based Scope 2 (REC/PPA) only in frontend, no backend validation. Corporate reporting needs consolidation boundary UI (not built).

### 6. Can it support multiple facilities?
**PARTIALLY** — Database schema supports it (`facilities`, `business_units`, closure tables). `GHGLedger` filters by facility. But: no facility CRUD API, no facility-level permissions, `MultiEntity` UI is read-only.

### 7. Can it reliably ingest factory and corporate operational data?
**NO** — CSV/Excel import pipeline is built but submits to disabled router. AI extraction pipeline exists but LLM gateway unverified. No ERP integration verified. Manual entry disabled.

### 8. Does CSV/Excel work end-to-end?
**NO** — Pipeline: Multer → Sheet discovery → Column mapping → Validation → Ingestion → Calculation → Ledger is **complete in code** but **blocked by disabled router**. Preview endpoint works.

### 9. Does AI extraction work end-to-end?
**NO** — Two-pass extraction pipeline implemented (`extractionOrchestrator.ts`, `twoPassExtractor.ts`) with classification, confidence, review queue. But: `aiModelGateway` not verified as real LLM; no cost controls; router disabled.

### 10. Are Scope 1 calculations reliable?
**YES (engine)** / **NO (frontend mismatch)** — `CalculationEngine` uses `decimal.js` with 50-digit precision, version-pinned factors, hash provenance. **But:** Frontend `EmissionTracking.js` shows factors 1000x backend (e.g., Diesel 2.68 vs 0.00268 tCO2/L). If frontend used standalone, numbers wrong.

### 11. Are Scope 2 calculations reliable?
**PARTIAL** — Location-based (CEA 0.000727 tCO2/kWh) correct in both. Market-based (REC, PPA Solar/Wind, Green Tariff) **only in frontend** — no backend storage, validation, or instrument tracking. Corporate customers cannot rely on market-based claims.

### 12. Which Scope 3 categories genuinely work?
**Factors exist for all 15** — But **workflow only for activity-based**. No supplier primary data collection (portal UI only). No spend-based factors seeded. No PCAF factors for investments. Categories 1, 2, 4, 6, 7, 8, 9, 11, 12, 13, 14, 15 have factors but no data ingestion workflow.

### 13. Are emission factors documented and version-controlled?
**YES (version-controlled)** / **NO (documented)** — `emission_factors` + `emission_factor_versions` tables with pinning (`factor_version_id` in ledger). Source, publisher, GWP basis, uncertainty tracked. **But:** No exported factor register for auditors. No human-readable documentation of sources.

### 14. Can facility-level emissions be consolidated correctly?
**DATA MODEL YES / UI NO** — `ghg_ledger` has `facility_id` + `organization_id`. Aggregation by org works. But: no consolidation boundary configuration UI, no BU-level rollup, no historical boundary change tracking.

### 15. Can the company generate a traceable GHG inventory?
**YES** — `ghg_ledger` is immutable, version-pinned, full provenance (source → factor → calculation → approval). `calculationHash`, `inputHash`, `provenanceHash` enable verification. Reconciliation view detects drift. **But:** Dashboard reads `emission_activities` not ledger — potential divergence.

### 16. Can BRSR-related outputs be generated accurately?
**LARGELY** — `reports.js` type='brsr' assembles from DB (Section A/B, P1-P9, Env P6). PDF generates with metadata. **Gaps:** Leadership indicators (P6-L) not fully mapped; intensity metrics client-side only; no assurance workflow.

### 17. Is the system secure enough for customer data?
**MOSTLY** — JWT + Firebase auth, RBAC (5 roles, 40+ perms), RLS on all tables, CSRF, rate limiting, Helmet CSP, encrypted secrets. **Critical gaps:** Facility-level access control missing (any org member sees all facilities); RLS `current_setting` unverified; no pen test; no malware scan on uploads.

### 18. Is the system ready for a controlled customer pilot?
**NOT TODAY** — **Blockers:** Router disabled, no test env, RLS unverified, facility RBAC missing, factor mismatch. **Estimated 6-8 weeks** to pilot-ready with dedicated team (see sprint plan in Executive Scorecard).

### 19. Is it ready for commercial production?
**NO** — Requires: CI/CD, staging, pen test, documentation, DR testing, runbooks, secret rotation, incident response, migration rollback, backup restore verification. **Estimated 12-16 weeks** from pilot start.

### 20. What must be completed to meet the 30 June 2027 target?

#### Immediate (Weeks 1-4) — Pilot Ready
1. Enable `/api/emissions` router in `server.js`
2. Provision test Supabase + GitHub Actions CI/CD
3. Fix frontend/backend factor unit alignment (1000x mismatch)
4. Add middleware to set `app.current_user_id` for RLS
5. Implement facility-level RBAC
5. Add market-based Scope 2 backend (contractual instruments table + validation)
6. Seed test data: 1 corporate + 1 manufacturing org with facilities
7. Pre-generate sample PDFs for demo

#### Short-term (Weeks 5-8) — Pilot Execution
8. Run penetration test (external)
9. Write User Guide, Admin Guide, API Reference
10. Document all emission factors with sources
11. Backup/restore drill in staging
12. Onboard 2 design partners (1 mfg, 1 corporate)
13. Weekly reconciliation review
14. Load test with realistic volumes

#### Medium-term (Weeks 9-16) — Commercial Ready
15. Implement secret rotation (Vault/AWS Secrets Manager)
16. Write incident response runbooks (top 5 scenarios)
17. Migration rollback scripts + test
18. Supplier portal submission API + invitation flow
19. Consolidation boundary UI + historical tracking
20. Production-based intensity model
21. Biogenic CO2 separation in Scope 1
22. IFRS S1/S2 / CDP / TCFD / GRI template implementation
23. Automated reconciliation cron + alerting
24. AI cost controls + usage logging

#### Ongoing
25. Quarterly pen tests
26. Monthly DR drills
27. Factor library updates (CEA, DEFRA, IPCC releases)
28. Regulatory tracking (BRSR, CCTS, PAT, SEBI circulars)

---

## Evidence-Backed Summary

| Claim | Verdict | Evidence |
|-------|---------|----------|
| "Core calculation engine is production-grade" | ✅ TRUE | `CalculationEngine.ts`: 7 methods, decimal.js precision, version pinning, hashes, idempotency |
| "GHG Ledger is immutable and auditable" | ✅ TRUE | Migration 060: trigger prevents mutation, SUPERSEDED/REVERSED lineage, reconciliation view |
| "Import pipeline handles real-world data" | ✅ CODE COMPLETE | Multer → Sheet discovery → Column mapping → Validation → Calculation → Ledger |
| "Approval workflow is complete" | ✅ CODE COMPLETE | MakerChecker: Draft→Submitted→Reviewed→Approved→Locked with reasons |
| "BRSR reporting is ready" | ⚠️ PARTIAL | Data model complete, PDF generates, Leadership indicators gap |
| "Multi-facility consolidation works" | ⚠️ DATA MODEL ONLY | No boundary UI, no BU rollup, no historical tracking |
| "Scope 3 is complete" | ❌ FALSE | Factors yes; supplier portal, spend-based, PCAF workflows missing |
| "Market-based Scope 2 works" | ❌ FALSE | Frontend only; no instrument tracking, no backend validation |
| "System is secure" | ⚠️ MOSTLY | AuthZ/AuthN good; facility RBAC, RLS setting, pen test missing |
| "Ready for pilot" | ❌ NOT TODAY | 5 P0 blockers; 6-8 weeks to ready |
| "Ready for commercial launch" | ❌ NO | 12-16 weeks from pilot start |

---

## Final Recommendation

**PROCEED WITH PILOT PREPARATION** — The core carbon accounting engine is genuinely strong (R4 on calculation, factors, ledger). The gaps are primarily in **plumbing** (disabled router, test env, RLS setting), **access control** (facility RBAC), and **completeness** (market-based Scope 2, supplier portal, documentation).

**DO NOT LAUNCH COMMERCIALLY** until pilot validates end-to-end flows with real customers and operational tooling (CI/CD, monitoring, runbooks) is in place.

**30 June 2027 is achievable** if:
- Team focuses exclusively on P0/P1 gaps for 8 weeks
- Pilot starts by mid-February 2027
- Commercial launch decision by end of May 2027

---

*End of Audit — All reports in `docs/audits/carbon-intelligence/`*