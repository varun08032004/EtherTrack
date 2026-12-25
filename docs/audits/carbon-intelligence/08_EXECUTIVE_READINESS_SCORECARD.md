# Executive Readiness Scorecard

**Audit Date:** 1 December 2026  
**Product:** EtherTrack Carbon Intelligence  
**Phase:** 8 — Executive Readiness Scorecard

---

## 1. Overall Product Status

| Dimension | Score | Status |
|-----------|-------|--------|
| **Functional Completeness** | 68% | Core engine works; key workflows disconnected |
| **Technical Quality** | 55% | TS errors, no tests, no CI/CD, security gaps |
| **Production Readiness** | 35% | No staging, no docs, no DR, no pen test |
| **Carbon Accounting Integrity** | 85% | Engine solid; factors need reconciliation |
| **Security Posture** | 65% | Good authz; missing facility control, pen test |
| **Operational Readiness** | 20% | Zero documentation, no runbooks |

**Overall: NOT READY for production. Pilot possible in 6-8 weeks with focused effort.**

---

## 2. Module Readiness Classifications

| Module | Classification | Implementation | Test Coverage | E2E Verified | Production Blockers | Confidence |
|--------|----------------|----------------|---------------|--------------|---------------------|------------|
| **Organisation Management** | R3 | 75% | Low | ❌ | Facility RBAC, boundary UI | Medium |
| **Facility Management** | R2 | 50% | None | ❌ | No API, no access control | Low |
| **User Management & Access** | R4 | 90% | Medium | ❌ | RLS setting unverified | Medium |
| **Manual Data Collection** | R3 | 85% | Low | ❌ | Router disabled | Medium |
| **CSV/Excel Import** | R3 | 80% | Low | ❌ | Router disabled | Medium |
| **AI Extraction** | R2 | 70% | None | ❌ | No cost controls, mock LLM | Low |
| **Scope 1** | R3 | 90% | None | ❌ | Factor unit mismatch | Medium |
| **Scope 2** | R3 | 85% | None | ❌ | Market-based backend missing | Medium |
| **Scope 3** | R2 | 80% factors / 30% workflow | None | ❌ | No supplier portal | Low |
| **Factor Library & Engine** | R4 | 95% | Low | ❌ | No reference tests | High |
| **Emissions Ledger** | R4 | 90% | None | ❌ | Dashboard reads wrong table | High |
| **Analytics** | R2 | 70% | None | ❌ | Reads emission_activities not ledger | Low |
| **Reporting** | R3 | 75% | None | ❌ | BRSR only partial | Medium |
| **Supplier Management** | R1 | 30% | None | ❌ | No backend API | Low |
| **Workflow & Approval** | R3 | 85% | Low | ❌ | Router disabled | Medium |
| **Security & Tenant Isolation** | R3 | 80% | None | ❌ | Facility control, pen test | Medium |
| **ERP/IoT** | R1 | 10% / 0% | None | ❌ | Not implemented | N/A |

**Readiness Scale:**
- **R0** — Not implemented
- **R1** — UI/placeholder only
- **R2** — Partially implemented
- **R3** — Implemented, not adequately verified
- **R4** — Functionally verified
- **R5** — Production-ready

---

## 3. Most Complete Capabilities (R3-R4)

| Capability | Evidence | Business Value |
|------------|----------|----------------|
| **Calculation Engine** | `CalculationEngine.ts` — 7 methods, version pinning, hashes, idempotency | Core IP; auditable, reproducible |
| **Factor Resolution** | `FactorResolutionService.ts` — Mode A/B, precedence, provenance | Single source of truth for factors |
| **GHG Ledger** | `ghg_ledger` + trigger immutability + reconciliation view | Authoritative, tamper-proof record |
| **Import Pipeline** | Multer → Sheet discovery → Column mapping → Validation → Calculation → Ledger | Handles real-world messy data |
| **Approval Workflow** | MakerChecker: Draft→Submitted→Reviewed→Approved→Locked | Governance, audit trail |
| **BRSR Data Model** | Section A/B, P1-P9, Env P6, metric registry, auto-compute | Regulatory reporting readiness |
| **Organisation Hierarchy** | Orgs, BUs, facilities, closure tables, consolidation approaches | Multi-entity support |

---

## 4. Incomplete Capabilities (R1-R2)

| Capability | Gap | Blocker For |
|------------|-----|-------------|
| **Facility Management** | No API, no UI for CRUD, no access control | Multi-facility customers |
| **Supplier Portal** | UI only, no submission API, no invitation | Scope 3 primary data |
| **Market-Based Scope 2** | Factors only in frontend, no instrument tracking | Corporate customers, RE100 |
| **Consolidation Boundary** | Service exists, no UI, no reporting | Group reporting |
| **ERP Integration** | Routes exist, unverified, no error reconciliation | Automated data ingest |
| **IoT/Device Integration** | Not implemented | Real-time monitoring |
| **IFRS/TCFD/GRI/CDP** | Templates only, no data mapping | Global compliance |
| **Production Intensity** | No production data model | Manufacturing KPIs |
| **Biogenic CO2** | Not separated in Scope 1 | Biomass users |
| **Documentation** | Zero guides | Customer onboarding |

---

## 5. Critical Blockers (Must Fix Before Pilot)

| # | Blocker | Impact | Effort |
|---|---------|--------|--------|
| 1 | **Emissions router disabled** | No manual entry, bulk, import, SSE | 1 day |
| 2 | **No test environment** | Cannot verify changes, CI/CD blocked | 1 week |
| 3 | **RLS backend setting unverified** | Silent data leakage or empty results | 2 days |
| 4 | **Facility access control missing** | Cross-facility data leakage | 1 week |
| 5 | **Frontend/backend factor mismatch (1000x)** | Wrong calculations | 2 days |
| 6 | **Market-based Scope 2 backend missing** | Corporate pilot incomplete | 1 week |
| 7 | **No CI/CD / staging** | Deploy risks, no pre-prod validation | 1 week |
| 8 | **No penetration testing** | Unknown vulnerabilities | 2 weeks |

---

## 6. Unverified Claims

| Claim | Status | Evidence |
|-------|--------|----------|
| "43/43 regression tests passing" | **FALSE** | Current run: 82 failed, 129 passed |
| "Carbon Intelligence production ready" | **FALSE** | 35% production readiness |
| "AI-assisted extraction working" | **PARTIAL** | Pipeline exists, LLM gateway unverified |
| "BRSR compliant" | **MISLEADING** | Data outputs only, no assurance |
| "Multi-entity consolidation" | **PARTIAL** | Schema only, no UI/reporting |
| "Scope 3 complete" | **FALSE** | Factors yes, workflow no |
| "Immutable ledger" | **TRUE** | Trigger-enforced, verified in code |
| "Version-controlled factors" | **TRUE** | `emission_factor_versions` + pinning |

---

## 7. Production Deployment Status

| Checkpoint | Status | Date Ready |
|------------|--------|------------|
| Code complete (core engine) | ✅ | Done |
| Feature complete (all modules) | ❌ | +8 weeks |
| Internal QA complete | ❌ | +6 weeks |
| Security review complete | ❌ | +4 weeks |
| Performance tested | ❌ | +4 weeks |
| Documentation complete | ❌ | +4 weeks |
| **Controlled Pilot** | **TARGET** | **~6-8 weeks** |
| **Commercial Launch** | **TARGET** | **~12-16 weeks** |

**30 June 2027 Target:** **ACHIEVABLE** if team focuses on P0/P1 gaps immediately.

---

## 8. Recommended Development Sequence

### Sprint 1-2 (Weeks 1-2): Foundation
- [ ] Provision test Supabase + GitHub Actions CI
- [ ] Enable `/api/emissions` router + verify RLS setting
- [ ] Fix frontend/backend factor unit alignment
- [ ] Run full test suite in CI against test DB

### Sprint 3-4 (Weeks 3-4): Security & Access
- [ ] Implement facility-level RBAC
- [ ] Add market-based Scope 2 backend (contractual instruments)
- [ ] Schedule penetration test
- [ ] Implement secret rotation (Vault)

### Sprint 5-6 (Weeks 5-6): Operational Readiness
- [ ] Write User Guide + Admin Guide + API Reference
- [ ] Document all emission factors with sources
- [ ] Create CSV import template + guide
- [ ] Backup/restore drill in staging

### Sprint 7-8 (Weeks 7-8): Pilot Launch
- [ ] Onboard 2 design partners (1 manufacturing, 1 corporate)
- [ ] Weekly reconciliation review
- [ ] Load test with 6 months × 3 facilities data
- [ ] Go/No-Go decision for commercial launch

---

*End of Executive Readiness Scorecard*