# Architecture Decision Log — EtherTrack Emissions Platform

## ADR-001: Canonical Calculation Engine as Single Source of Truth

**Date**: 2026-08-24
**Status**: ACCEPTED
**Phase**: 4

### Context
Current system has 6 calculation pathways using different factor sources:
1. Manual Entry (client preview) → `calcWithVersion()` client-side
2. Manual Entry (server save) → `verifyCO2e()` with hardcoded `SERVER_EF`
3. AI Parser → parent EF map
4. CSV Import → hardcoded `SERVER_EF`
5. Calculation API → `EmissionFactorLibrary` (DB)
6. Bulk Calculation API → `EmissionFactorLibrary` (DB)
7. Report Generation → client-supplied emissions

### Decision
Build a **single canonical calculation engine** that all pathways must invoke. The engine will:
- Accept: `ActivityData + FactorVersion + MethodologyVersion + Config`
- Return: `CalculatedEmission + Uncertainty + Provenance`
- Use high-precision arithmetic (decimal.js)
- Be deterministic and versioned

### Consequences
- **Positive**: Single source of truth; audit reproducibility; consistent results
- **Negative**: Significant refactor; all pathways must migrate; performance overhead for simple calculations
- **Migration**: Phase 4 builds engine; Phase 5 migrates pathways

---

## ADR-002: Emission Factor Versioning — Point-in-Time Resolution Mandatory

**Date**: 2026-08-24
**Status**: ACCEPTED
**Phase**: 2

### Context
- `emission_factors` table has `effective_from`/`effective_to` dates
- `emission_factor_versions` table exists (migration 013) but **never read**
- Client-side `calcWithVersion()` does version resolution but server doesn't
- Historical calculations cannot be reproduced after factor updates

### Decision
**All factor resolution must be point-in-time**. The canonical engine will:
- Accept `calculation_date` or `factor_version_id` explicitly
- Query `emission_factor_versions` for historical calculations
- Fall back to current factor only for new calculations
- Store `factor_version_id` on every `CalculatedEmission` record

### Consequences
- **Positive**: Historical reproducibility; audit defensibility
- **Negative**: More complex factor lookup; storage for version IDs
- **Implementation**: Factor resolution service with caching

---

## ADR-003: Unit System — Base Units with Explicit Conversion

**Date**: 2026-08-24
**Status**: ACCEPTED
**Phase**: 3

### Context
- Current EF map has unit inconsistency: market-based factors in kgCO2/kWh, location in tCO2/kWh
- `emissionFactorLibrary.ts:159-161` throws error on unit mismatch
- No conversion between kWh/MWh, L/m³, kg/tonne, etc.

### Decision
- **Store all factors in base SI units** (tCO2 per base unit)
- **Explicit conversion layer** for input/output units
- Only scientifically valid conversions allowed (kWh↔MWh, kg↔tonne, L↔m³ with density)
- Reject invalid conversions (energy↔mass without physical basis)
- Conversion rules versioned for historical reproducibility

### Consequences
- **Positive**: Eliminates unit errors; deterministic; auditable
- **Negative**: More upfront work; conversion rules must be maintained
- **Implementation**: Unit taxonomy + conversion service + validation

---

## ADR-004: Organizational Boundaries — GHGP Consolidation Approach

**Date**: 2026-08-24
**Status**: ACCEPTED
**Phase**: 1

### Context
- Current: Single `org_id` on `emission_activities`
- No facility hierarchy, no subsidiary management
- GHGP requires consolidation approach (equity share / financial control / operational control)

### Decision
Implement **hierarchical organization model**:
```
Organization (root)
  └── Business Unit / Subsidiary
        └── Facility
              └── Asset
                    └── Emission Source
```
- Each node has `consolidation_approach`: equity_share | financial_control | operational_control
- Emissions aggregate bottom-up per approach
- Base year recalculation triggered on hierarchy changes

### Consequences
- **Positive**: GHGP compliant; serves enterprise groups; proper consolidation
- **Negative**: New tables; migration complexity; UI complexity
- **Tables**: `organizations`, `business_units`, `facilities`, `assets`, `emission_sources`

---

## ADR-005: Evidence Linkage — Direct Activity-Evidence Relationship

**Date**: 2026-08-24
**Status**: ACCEPTED
**Phase**: 6

### Context
- `emission_evidence` links to `mrv_plans` only (`plan_id` FK)
- `activity_id` is nullable and unused
- Manual/CSV/AI entries have no evidence trail

### Decision
**Direct foreign key from evidence to activity**:
- `emission_evidence.activity_id` NOT NULL for non-MRV evidence
- Evidence required for MEASURED/ESTIMATED quality tiers
- Evidence optional but encouraged for DERIVED/ASSUMED
- Evidence hash stored for integrity

### Consequences
- **Positive**: Full traceability; auditor can verify every activity
- **Negative**: Schema change; migration; UI changes for evidence upload
- **Migration**: ALTER TABLE + backfill for existing MRV evidence

---

## ADR-006: Data Quality Classification — Four-Tier System

**Date**: 2026-08-24
**Status**: ACCEPTED
**Phase**: 6

### Context
- No distinction between measured, estimated, derived, assumed data
- All emissions reported as single-point estimates
- `uncertainty_pct` column exists but unused

### Decision
**Mandatory quality tier on every activity record**:
| Tier | Definition | Typical Uncertainty |
|------|------------|---------------------|
| MEASURED | Direct measurement (meter, sensor, invoice) | ±2-5% |
| ESTIMATED | Calculated from measured proxies | ±10-20% |
| DERIVED | Calculated from other estimated data | ±20-35% |
| ASSUMED | Default factors, industry averages | ±35-50% |

- Tier stored on `emission_activities.quality_tier`
- Propagates to calculated emissions and reports
- Uncertainty engine uses tier for Monte Carlo

### Consequences
- **Positive**: Auditor can assess reliability; uncertainty propagation works
- **Negative**: Requires user discipline; UI must enforce
- **Default**: MANUAL_ENTRY → ESTIMATED; AI_PARSER → MEASURED (with confidence); CSV → ESTIMATED

---

## ADR-007: Market-Based Scope 2 — Instrument Registry Required

**Date**: 2026-08-24
**Status**: ACCEPTED
**Phase**: 9

### Context
- Current: Factors for REC (0.0), Solar PPA (0.041), Wind PPA (0.011), Green Tariff (0.0)
- No tracking of actual instruments (serial, vintage, registry, contract)
- BRSR auto-populate uses carbon credit trades as market instruments (incorrect)

### Decision
**Implement Market Instrument Registry**:
| Field | Purpose |
|-------|---------|
| instrument_id | Unique identifier |
| type | REC | PPA | GREEN_TARIFF | OTHER |
| registry | I-REC | APX | NEPOOL | GEC | OTHER |
| serial_number | Registry serial |
| vintage | Generation year |
| quantity_mwh | MWh represented |
| facility_id | Generation facility |
| technology | SOLAR | WIND | HYDRO | BIOMASS | OTHER |
| geography | Grid region |
| ownership | OWNED | CONTRACTED |
| allocation_method | PERCENTAGE | SPECIFIC_MWH |
| retirement_status | ACTIVE | RETIRED | EXPIRED |

- Scope 2 market calculation allocates instruments to consumption
- Residual mix used for unallocated consumption
- Dual reporting enforced (both location and market required)

### Consequences
- **Positive**: GHGP Scope 2 compliant; prevents greenwashing; auditable
- **Negative**: New tables; complex allocation logic; data entry burden
- **Tables**: `market_instruments`, `instrument_allocations`, `residual_mix_factors`

---

## ADR-008: Scope 3 — Per-Category Methodology Implementation

**Date**: 2026-08-24
**Status**: ACCEPTED
**Phase**: 10

### Context
- 15 GHGP categories in methodology template
- Only ~25 activity factors exist
- No spend-based, supplier-specific, or hybrid methods

### Decision
**Implement methodologies per category**, not generic:
| Category | Primary Method | Secondary | Notes |
|----------|----------------|-----------|-------|
| Cat 1: Purchased Goods | Spend-based (EEIO) | Supplier-specific | Map spend → sector → EXIOBASE/DEFRA |
| Cat 2: Capital Goods | Spend-based | Activity-based | Separate from OpEx |
| Cat 3: Fuel/Energy | Activity-based | Supplier-specific | Upstream extraction, T&D |
| Cat 4: Upstream Transport | Activity-based (t-km) | Spend-based | Mode-specific factors |
| Cat 5: Waste | Activity-based | Waste-type specific | Disposal method matters |
| Cat 6: Business Travel | Activity-based | Distance/class | Radiative forcing for air |
| Cat 7: Commuting | Survey + activity | Regional averages | Mode + distance distribution |
| Cat 8: Upstream Leased | Activity-based | Lease-specific | Lessee vs lessor |
| Cat 9: Downstream Transport | Activity-based | Customer-specific | |
| Cat 10: Processing Sold | Activity-based | Product-specific | |
| Cat 11: Use of Sold | Activity-based | Product energy use | Grid factor by region |
| Cat 12: End-of-Life | Activity-based | Waste-type | |
| Cat 13: Downstream Leased | Activity-based | Lessee data | |
| Cat 14: Franchises | Activity-based | Franchise reports | |
| Cat 15: Investments | PCAF | Asset-class | Equity/debt/project finance |

- Spend-based engine (Phase 11) feeds Cat 1, 2
- Supplier portal (Phase 12) feeds supplier-specific
- Methodology selection stored per category per org

### Consequences
- **Positive**: GHGP compliant; category-appropriate accuracy; audit defensible
- **Negative**: Significant implementation effort per category
- **Prioritization**: Cat 1, 3, 4, 6 first (highest impact for Indian enterprises)

---

## ADR-009: Uncertainty Engine — Monte Carlo + Analytical

**Date**: 2026-08-24
**Status**: ACCEPTED
**Phase**: 14

### Context
- `uncertainty_pct` on factors unused
- No uncertainty on activity data
- Single-point estimates only

### Decision
**Two-tier uncertainty propagation**:
1. **Analytical** (fast, for reporting): Root-sum-square of component uncertainties
2. **Monte Carlo** (accurate, for assurance): 10,000+ iterations per report

**Uncertainty sources**:
- Factor uncertainty (from `emission_factors.uncertainty_pct`)
- Activity uncertainty (from quality tier: MEASURED ±2%, ESTIMATED ±15%, etc.)
- Methodology uncertainty (per-category defaults)
- Conversion uncertainty (unit conversion rules)

**Output**: Central estimate + 95% CI + major contributors

### Consequences
- **Positive**: Audit-ready; decision-grade reporting; ISO 14064 aligned
- **Negative**: Computational cost; complexity; requires uncertainty data quality
- **Optimization**: Cache factor uncertainties; async MC jobs; pre-computed analytical

---

## ADR-010: Reporting — Structured Data, Not Hardcoded Templates

**Date**: 2026-08-24
**Status**: ACCEPTED
**Phase**: 15

### Context
- Current PDF generator has hardcoded text, tables, uncertainty values
- Reports cannot be independently recalculated
- BRSR/TCFD/CDP templates are static

### Decision
**Report engine consumes structured JSON** from ledger:
```json
{
  "organizational_boundary": {...},
  "operational_boundary": {...},
  "methodology_version": "GHGP-2015",
  "reporting_period": "2024-04-01/2025-03-31",
  "base_year": 2023,
  "scope1": {"total": 1234.5, "by_facility": {...}, "by_source": {...}},
  "scope2_location": {...},
  "scope2_market": {"instruments": [...], "residual_mix": {...}},
  "scope3": {"by_category": {...}, "methodology": {...}},
  "uncertainty": {"central": 1500, "ci95": [1400, 1600], "contributors": [...]},
  "exclusions": [...],
  "evidence_references": [...]
}
```
- PDF/Excel/CSV are **renderers** of this structure
- Report version = methodology version + factor version + engine version
- Full reproducibility: re-render from same structured data

### Consequences
- **Positive**: Reproducible; multi-format; audit trail in report; versioned
- **Negative**: Refactor PDF generator; structured data pipeline
- **Implementation**: Reporting service → structured data → renderers

---

## ADR-011: India Regulatory Layer — Versioned Rules Engine

**Date**: 2026-08-24
**Status**: ACCEPTED
**Phase**: 16

### Context
- BRSR, CCTS, PAT, CEA factors all evolving
- Current: Hardcoded in routes, templates, frontend
- SEBI circulars change; CEA annual updates; CCTS rules not finalized

### Decision
**Versioned regulatory rules engine** separate from calculation engine:
- Rules versioned by regulation + effective date
- Rule types: factor override, disclosure requirement, calculation formula, threshold
- Rules engine evaluates applicable rules for org + period
- Audit trail: which rules applied to which calculation

**Supported frameworks**:
- BRSR Core (SEBI) — Principle 6 energy/water/waste + GHG
- CCTS — GEI calculation, CCC surrender, registry sync
- PAT — SEC baseline/target, ESCert, gate-to-gate
- CEA — Annual grid factor + T&D losses
- BEE S&L — Appliance/sector standards

### Consequences
- **Positive**: Regulatory changes without code deploy; audit trail; multi-framework
- **Negative**: Rules engine complexity; version management; testing burden
- **Implementation**: Rules DSL or JSON logic + evaluator service

---

## ADR-012: Verification Workflow — ISO 14064-3 Aligned

**Date**: 2026-08-24
**Status**: ACCEPTED
**Phase**: 17

### Context
- Verifier registry exists (`emission_verifiers`)
- MRV workflow exists (`mrv_plans`, `verification_findings`)
- No assurance levels, no sampling, no workpapers

### Decision
**Full ISO 14064-3 aligned verification workflow**:
1. **Strategic Review** → Risk assessment → Verification plan
2. **Detailed Testing** → Sampling → Evidence requests → Findings
3. **Nonconformities** → Corrective actions → Management responses
4. **Verification Conclusion** → Opinion (unqualified/qualified/adverse)
5. **Workpapers** → Structured evidence package for auditor

**Assurance levels**: Limited | Reasonable
**Scope**: Organizational | Facility | Project

### Consequences
- **Positive**: Enables assurance revenue; enterprise requirement; audit-ready
- **Negative**: Complex workflow; verifier UI; evidence management
- **Integration**: Uses existing MRV tables; extends with assurance fields

---

## ADR-013: Decimal Arithmetic — No Floating Point for Carbon

**Date**: 2026-08-24
**Status**: ACCEPTED
**Phase**: 4

### Context
- JavaScript `number` (IEEE 754) used everywhere
- Floating-point errors accumulate in aggregation
- Financial-grade precision required

### Decision
**Use `decimal.js` (or equivalent) for all carbon arithmetic**:
- Factor × quantity → Decimal
- Aggregation → Decimal
- Report totals → Decimal
- Only final display → float/string

**Precision**: 18 decimal places minimum (matching `NUMERIC(20,8)` in DB)

### Consequences
- **Positive**: Eliminates floating-point errors; financial-grade; auditable
- **Negative**: Performance overhead; bundle size; learning curve
- **Mitigation**: Cache factor resolutions; benchmark; async for bulk

---

## ADR-014: No Fake Compliance — Documented Alignment Only

**Date**: 2026-08-24
**Status**: ACCEPTED
**Phase**: ALL

### Context
- Marketing materials may claim "GHG Protocol compliant", "BRSR compliant"
- Implementation has fundamental gaps

### Decision
**Strict terminology policy**:
| Term | When Allowed |
|------|--------------|
| "compliant" | Never (certification requires third-party) |
| "aligned" | Implementation covers material requirements |
| "partially aligned" | Some requirements met, gaps documented |
| "supports" | Platform provides tools for requirement |
| "ready for" | Platform enables preparation, not certification |
| "not yet supported" | Honest gap disclosure |

- Every framework gets a **Compliance Matrix** (COMPLIANCE_MATRIX.md)
- Matrix updated each phase; gaps explicit
- No compliance claims in UI, docs, marketing without matrix reference

### Consequences
- **Positive**: Credibility; legal safety; customer trust
- **Negative**: Marketing constraint; requires honest gap disclosure
- **Enforcement**: Code review checks; documentation review

---

## ADR-015: Phase Gates — No Phase Advancement Without Evidence

**Date**: 2026-08-24
**Status**: ACCEPTED
**Phase**: 0

### Context
- 25 phases planned
- Risk of "phase completion" without actual verification

### Decision
**Mandatory phase gate checklist** (from PROGRAM_MASTER.md):
- [ ] Functional: implementation + integration + migrations complete
- [ ] Testing: unit + integration + regression + negative + edge-case + adversarial
- [ ] Security: authorization + tenant isolation + malicious input + privilege boundaries
- [ ] Data: migrations validated + existing data preserved + rollback tested
- [ ] Performance: appropriate load/performance tests
- [ ] Documentation: architecture + API + DB + runbook + decisions updated
- [ ] Verification: old vs new behavior compared + test suite passes + no critical defects
- [ ] Git: milestone committed + commit hash recorded

**No phase advancement without ALL gates passing**.

### Consequences
- **Positive**: Quality guarantee; prevents technical debt; evidence-based progress
- **Negative**: Slower apparent velocity; more process
- **Enforcement**: TPM role; milestone reports required