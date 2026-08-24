# Known Gaps — EtherTrack Emissions Platform

## P0 — Critical Calculation Correctness

| ID | Gap | Severity | Evidence | Impact |
|----|-----|----------|----------|--------|
| GAP-001 | 6 calculation pathways produce different results | P0 | Manual, AI, CSV, API, Bulk, Report all use different factor sources | Audit failure; inconsistent emissions |
| GAP-002 | Hardcoded `SERVER_EF` map in validation | P0 | `routes/emissions.js:168-181` — 13 factors hardcoded | Factors can't be updated without deploy; diverges from DB |
| GAP-003 | Factor versioning not enforced in calculation | P0 | `emissionFactorLibrary.ts:145-153` ignores `emission_factor_versions` | Historical calculations not reproducible |
| GAP-004 | `emission_factor_versions` table never read | P0 | Migration 013 creates table; no code queries it | Point-in-time factor resolution broken |
| GAP-005 | Unit inconsistency in EF map | P0 | Market-based factors in kgCO2/kWh vs location in tCO2/kWh | Calculation errors for Scope 2 market |
| GAP-006 | No centralized canonical calculation engine | P0 | 4/6 pathways bypass `EmissionCalculationEngine` | No single source of truth |

## P1 — Enterprise Architecture Gaps

| ID | Gap | Severity | Evidence | Impact |
|----|-----|----------|----------|--------|
| GAP-007 | No organizational boundary model | P1 | Single `org_id` on `emission_activities` | Cannot serve groups/subsidiaries; no consolidation |
| GAP-008 | No facility/asset registry | P1 | Tables missing | No operational boundaries; no source-level accountability |
| GAP-009 | No operational emission-source registry | P1 | Tables missing | Cannot categorize sources per GHGP |
| GAP-010 | Scope 2 market-based instruments not tracked | P1 | Factors exist (0.0, 0.041, 0.011) but no REC serial, PPA ID, vintage | Greenwashing risk; non-compliant with GHGP Scope 2 |
| GAP-011 | Scope 3 methodology absent | P1 | 15 categories in template; only ~25 activity factors | 80%+ of corporate emissions unaddressed |
| GAP-012 | No uncertainty propagation | P1 | `uncertainty_pct` column exists, never used | False precision; audit finding |
| GAP-013 | Weak base year management | P1 | `profile.base_year` field only; no recalculation triggers | Non-comparable years; no structural change handling |
| GAP-014 | Evidence not directly linked to activities | P1 | `emission_evidence.activity_id` nullable; MRV-only | Cannot trace manual/CSV/AI entries to evidence |
| GAP-015 | No M/E/D/A data quality classification | P1 | Not implemented | Auditor cannot assess reliability |

## P2 — Functional Gaps

| ID | Gap | Severity | Evidence | Impact |
|----|-----|----------|----------|--------|
| GAP-016 | No unit conversion layer | P2 | `emissionFactorLibrary.ts:159-161` throws on unit mismatch | MWh vs kWh, L vs m³, kg vs tonne all error |
| GAP-017 | No idempotency on emission log/bulk | P2 | Only on trades/subscriptions | Duplicate records on retry |
| GAP-018 | AI Parser brittle (2000+ lines regex) | P2 | `AIParser.js` no test coverage | Extraction failures, maintenance burden |
| GAP-019 | BRSR auto-populate conflates offsets | P2 | `brsr.js:331-332` uses trades as Scope 2 market | Voluntary offsets ≠ contractual instruments |
| GAP-020 | Floating-point aggregation | P2 | JavaScript `number` throughout | Rounding errors at scale |
| GAP-021 | No spend-based Scope 3 engine | P2 | Only activity-based factors | Missing 60-80% of Scope 3 for manufacturers |
| GAP-022 | No supplier engagement portal | P2 | `SupplierPortal.js` stub only | Cannot collect primary supplier data |
| GAP-023 | No SBTi target validation | P2 | Manual entry only | Invalid targets accepted |
| GAP-024 | No scenario analysis engine | P2 | Not implemented | No transition planning |
| GAP-025 | Reports not reproducible | P2 | Client-supplied data to PDF generator | Auditor cannot recalculate from source |

## P3 — Advanced/Competitive Gaps

| ID | Gap | Severity | Evidence | Impact |
|----|-----|----------|----------|--------|
| GAP-026 | No ISO 14064-1 alignment | P3 | No org boundary, base year procedure, uncertainty | Cannot claim ISO readiness |
| GAP-027 | No CDP/ISSB/CSRD reporting | P3 | Templates exist but empty | International enterprise demand unmet |
| GAP-028 | No ERP/utility connectors | P3 | `ERPSync.js` empty | Manual entry at scale |
| GAP-029 | No verification workflow | P3 | Verifier registry only; no protocol | Cannot offer assurance |
| GAP-030 | No carbon removal tracking | P3 | Not implemented | Emerging regulatory requirement |
| GAP-031 | Limited analytics | P3 | Basic charts only | No benchmarking, MAC curves, hotspots |
| GAP-032 | No advanced targets engine | P3 | Manual entry only | No pathway validation |
| GAP-033 | Security not adversarially tested | P3 | Basic RBAC only | Enterprise CISO requirement |

---

## Gap Resolution Tracking

| Gap ID | Target Phase | Status | Resolution Approach |
|--------|--------------|--------|---------------------|
| GAP-001 | Phase 4-5 | PENDING | Single canonical engine; migrate all pathways |
| GAP-002 | Phase 4 | PENDING | Delete SERVER_EF; enforce DB factor resolution |
| GAP-003 | Phase 4 | PENDING | `calculateCO2e` must read `emission_factor_versions` |
| GAP-004 | Phase 2 | PENDING | Versioned factor resolution service |
| GAP-005 | Phase 3 | PENDING | Unit normalization engine; all factors in base units |
| GAP-006 | Phase 4-5 | PENDING | Canonical engine + pathway migration |
| GAP-007 | Phase 1 | PENDING | Org hierarchy tables + consolidation logic |
| GAP-008 | Phase 1 | PENDING | Facility/Asset/Source tables |
| GAP-009 | Phase 1 | PENDING | Emission Source registry |
| GAP-010 | Phase 9 | PENDING | Instrument registry + allocation engine |
| GAP-011 | Phase 10 | PENDING | Per-category methodology implementation |
| GAP-012 | Phase 14 | PENDING | Uncertainty engine (Monte Carlo) |
| GAP-013 | Phase 7 | PENDING | Base year policy engine |
| GAP-014 | Phase 6 | PENDING | FK on emission_evidence.activity_id; required on submit |
| GAP-015 | Phase 6 | PENDING | 4-tier flag on activity records |
| GAP-016 | Phase 3 | PENDING | Unit conversion service |
| GAP-017 | Phase 5 | PENDING | Idempotency keys on /log and /bulk |
| GAP-018 | Phase 5 | PENDING | Replace regex with ML or structured extraction |
| GAP-019 | Phase 9 | PENDING | Separate offset tracking from market instruments |
| GAP-020 | Phase 4 | PENDING | decimal.js for carbon arithmetic |
| GAP-021 | Phase 11 | PENDING | ERP → spend → EEIO factor engine |
| GAP-022 | Phase 12 | PENDING | Supplier portal with data requests |
| GAP-023 | Phase 19 | PENDING | SBTi criteria validation engine |
| GAP-024 | Phase 19 | PENDING | NGFS/IEA scenario modeling |
| GAP-025 | Phase 15 | PENDING | Reports from ledger, not client data |
| GAP-026 | Phase 21 | PENDING | ISO 14064 requirement mapping |
| GAP-027 | Phase 21 | PENDING | Versioned framework implementations |
| GAP-028 | Phase 18 | PENDING | Connector framework + priority integrations |
| GAP-029 | Phase 17 | PENDING | Full ISO 14064-3 workflow |
| GAP-030 | Phase 10 | PENDING | Removal categories in Scope 1/3 |
| GAP-031 | Phase 20 | PENDING | Benchmarking, MAC curves, hotspot detection |
| GAP-032 | Phase 19 | PENDING | Target pathway validation |
| GAP-033 | Phase 22 | PENDING | Dedicated adversarial security audit |

---

## Verification Notes

All gaps verified against actual codebase during Phase 0 inspection (2026-08-24).
Source files referenced are accurate as of commit `10614cae`.