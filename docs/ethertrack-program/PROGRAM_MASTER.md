# EtherTrack Emissions Platform — Engineering Program Master

## Program Overview

**Objective**: Transform EtherTrack from a carbon credit marketplace with basic emission tracking into a **production-grade, enterprise-ready, highly auditable carbon-accounting platform** designed to be one of the strongest platforms in India.

**Baseline Audit Scores** (from independent audit 2026-08-24):
- Audit Readiness: 38/100
- Carbon-Accounting Maturity: 25/100
- Audit Maturity: 30/100
- Reporting Maturity: 45/100
- India Readiness: 40/100
- International Readiness: 20/100
- Competitive Maturity: 15/100

**Current Phase**: Phase 0 — Program Initialization

**Target End State**: A platform where an enterprise can define boundaries, collect activity data, attach evidence, validate, calculate deterministically, track uncertainty, preserve lineage, approve, reproduce historical calculations, aggregate across hierarchies, manage base years, calculate all three scopes with proper methodologies, generate audit-ready reports for BRSR/GHG Protocol/ISO 14064, and support verification workflows.

---

## Phase Structure

| Phase | Title | Status | Target |
|-------|-------|--------|--------|
| 0 | Program Initialization | IN_PROGRESS | Baseline documented, rollback point established |
| 1 | Canonical Carbon Accounting Domain Model | PENDING | Domain model documented and coherent |
| 2 | Emission Factor Registry | PENDING | Production-grade factor registry with versioning |
| 3 | Unit & Normalization Engine | PENDING | Deterministic unit conversions |
| 4 | Deterministic Calculation Engine | PENDING | Single canonical calculation engine |
| 5 | Migrate All Ingestion Pathways | PENDING | All pathways use canonical engine |
| 6 | Activity Data + Evidence + Data Quality | PENDING | Evidence, quality classification, approval workflow |
| 7 | GHGP Boundaries + Base Year | PENDING | Org/operational boundaries, base year management |
| 8 | Scope 1 Engine | PENDING | Stationary, mobile, fugitive, process, biogenic |
| 9 | Scope 2 Engine | PENDING | Location-based + market-based with instrument tracking |
| 10 | Scope 3 Engine | PENDING | All 15 categories with appropriate methodologies |
| 11 | Spend-Based Engine | PENDING | ERP → spend → EEIO factors |
| 12 | Supplier Engagement | PENDING | Supplier portal with data requests |
| 13 | GHG Ledger | PENDING | Immutable ledger with adjustments/restatements |
| 14 | Uncertainty Engine | PENDING | Monte Carlo / analytical uncertainty propagation |
| 15 | Reporting Engine | PENDING | Structured, reproducible reports |
| 16 | India Regulatory Layer | PENDING | BRSR, CCTS, PAT, CEA versioned rules |
| 17 | Verification & Assurance | PENDING | Verifier workflow, findings, workpapers |
| 18 | Enterprise Data Connectors | PENDING | SAP, Tally, Zoho, utility, fuel, travel |
| 19 | Targets & Scenario Engine | PENDING | SBTi validation, NGFS scenarios |
| 20 | Advanced Analytics | PENDING | Benchmarking, hotspots, MAC curves |
| 21 | International Reporting | PENDING | CDP, ISSB, CSRD, ISO 14064 |
| 22 | Security Hardening | PENDING | Adversarial testing, tenant isolation |
| 23 | Performance & Scale | PENDING | 100k-10M activities, async jobs |
| 24 | Disaster Recovery & Operations | PENDING | Backup, restore, observability, runbooks |
| 25 | Final Assurance Audit | PENDING | Independent adversarial audit |

---

## Non-Negotiable Principles

1. **Correctness before features** — Never prioritize a feature over calculation correctness
2. **One source of truth** — Single authoritative calculation engine
3. **Deterministic calculations** — Same inputs → same outputs forever
4. **Historical reproducibility** — Never silently rewrite history
5. **Provenance everywhere** — Full traceability from report to source evidence
6. **No fake compliance** — Use "aligned/partially aligned/not supported" not "compliant"
7. **Never invent regulatory requirements** — Verify, document version, implement versioned rules
8. **Preserve existing working functionality** — Don't break marketplace while improving emissions
9. **No giant rewrites without justification** — Controlled migration, backwards compatibility

---

## Git Discipline

- Baseline commit: `10614cae` (2026-08-24, before carbon intelligence work)
- Current branch: `main` (up to date with origin/main)
- Commit style: `feat(scope): description` / `test(scope): description` / `fix(scope): description`
- No enormous undocumented commits
- Milestone commits recorded in program memory

---

## Phase Gates (Each Phase Must Satisfy)

- [ ] Functional: implementation + integration + migrations complete
- [ ] Testing: unit + integration + regression + negative + edge-case + adversarial tests
- [ ] Security: authorization + tenant isolation + malicious input + privilege boundaries
- [ ] Data: migrations validated + existing data preserved + rollback tested
- [ ] Performance: appropriate load/performance tests
- [ ] Documentation: architecture + API + DB + runbook + decisions updated
- [ ] Verification: old vs new behavior compared + test suite passes + no critical defects
- [ ] Git: milestone committed + commit hash recorded in program memory

---

## Memory Checkpoint Protocol

Before every milestone completion, update:
- `CURRENT_CONTEXT.md`
- `COMPLETED_WORK.md`
- `NEXT_ACTIONS.md`
- `IMPORTANT_DECISIONS.md`
- `FAILED_APPROACHES.md`
- `PHASE_STATUS.md`

At beginning of every session: **READ PERSISTENT MEMORY FIRST**.