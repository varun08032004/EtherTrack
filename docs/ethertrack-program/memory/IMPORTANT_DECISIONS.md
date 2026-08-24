# Important Decisions — EtherTrack Emissions Program

## 2026-08-24: Program Initialization Decisions

### 1. Single Canonical Calculation Engine (ADR-001)
**Decision**: All 6 calculation pathways must migrate to one canonical engine.
**Rationale**: Current system produces different results for same inputs; audit impossible.
**Impact**: Major refactor (Phases 4-5); breaks no existing marketplace functionality.
**Reversibility**: Low — once pathways migrate, old code removed.

### 2. Point-in-Time Factor Resolution Mandatory (ADR-002)
**Decision**: `emission_factor_versions` table must be read for all historical calculations.
**Rationale**: Current code ignores version table; CEA factors update annually; cannot reproduce prior years.
**Impact**: FactorResolutionService required; caching for performance.
**Reversibility**: Medium — can fallback to current factor for new calculations only.

### 3. Base Units with Explicit Conversion (ADR-003)
**Decision**: Store all factors in base SI units; explicit conversion layer for input/output.
**Rationale**: Current market-based factors in kgCO2/kWh vs location in tCO2/kWh; no kWh↔MWh conversion.
**Impact**: UnitConversionService needed; rejects invalid conversions (energy↔mass without physics).
**Reversibility**: Low — fundamental to calculation correctness.

### 4. GHGP Organizational Boundaries (ADR-004)
**Decision**: Hierarchical org model with consolidation approaches (equity/financial/operational control).
**Rationale**: Single `org_id` cannot serve enterprise groups; GHGP requires consolidation method.
**Impact**: New tables (organizations, business_units, facilities, assets, emission_sources); migration complexity.
**Reversibility**: Low — schema change.

### 5. Direct Evidence-Activity Link (ADR-005)
**Decision**: `emission_evidence.activity_id` NOT NULL for non-MRV evidence; required for MEASURED/ESTIMATED tiers.
**Rationale**: Current evidence only links to MRV plans; manual/CSV/AI entries have no evidence trail.
**Impact**: Schema change + migration; UI changes for evidence upload.
**Reversibility**: Medium — ALTER TABLE + backfill.

### 6. Four-Tier Data Quality Classification (ADR-006)
**Decision**: Mandatory quality_tier on every activity: MEASURED/ESTIMATED/DERIVED/ASSUMED.
**Rationale**: All emissions currently single-point estimates; uncertainty_pct column unused.
**Impact**: Propagates to uncertainty engine; UI must enforce; defaults by ingestion channel.
**Reversibility**: Medium — column addition + UI enforcement.

### 7. Market Instrument Registry for Scope 2 (ADR-007)
**Decision**: Track RECs, PPAs, Green Tariffs with serial, vintage, registry, allocation.
**Rationale**: Current factors only (0.0, 0.041, 0.011); no instrument tracking; BRSR uses trades incorrectly.
**Impact**: New tables (market_instruments, instrument_allocations, residual_mix_factors); allocation engine.
**Reversibility**: Low — new domain model.

### 8. Per-Category Scope 3 Methodologies (ADR-008)
**Decision**: Implement GHGP Category 1-15 with appropriate methods (spend-based, activity-based, supplier-specific).
**Rationale**: 15 categories in template but only ~25 factors; no spend-based, no supplier-specific.
**Impact**: Spend-based engine (Phase 11), Supplier portal (Phase 12), category-specific implementations.
**Reversibility**: Medium — incremental per category.

### 9. Monte Carlo + Analytical Uncertainty (ADR-009)
**Decision**: Two-tier uncertainty: analytical (fast, reporting) + Monte Carlo (accurate, assurance).
**Rationale**: Single-point estimates not audit-ready; ISO 14064 requires uncertainty.
**Impact**: UncertaintyEngine service; async MC jobs; cached factor uncertainties.
**Reversibility**: Medium — service extraction.

### 10. Structured Data Reporting (ADR-010)
**Decision**: Report engine consumes structured JSON from ledger; PDF/Excel/CSV are renderers.
**Rationale**: Current PDF generator has hardcoded values; reports not reproducible.
**Impact**: Reporting service → structured data → renderers; full reproducibility.
**Reversibility**: Medium — refactor PDF generator.

### 11. Versioned India Regulatory Rules Engine (ADR-011)
**Decision**: Separate rules engine for BRSR, CCTS, PAT, CEA with versioned rules by regulation+date.
**Rationale**: Regulations change frequently; hardcoded in routes/templates currently.
**Impact**: Rules DSL/JSON + evaluator service; audit trail of applied rules.
**Reversibility**: Medium — service extraction.

### 12. ISO 14064-3 Verification Workflow (ADR-012)
**Decision**: Full assurance workflow: strategic review → testing → findings → opinion → workpapers.
**Rationale**: Verifier registry + MRV exist but no assurance levels, sampling, workpapers.
**Impact**: Extended MRV tables; assurance UI; evidence packages.
**Reversibility**: Medium — workflow extension.

### 13. Decimal Arithmetic for Carbon (ADR-013)
**Decision**: Use `decimal.js` for all carbon arithmetic; no JavaScript `number`.
**Rationale**: Floating-point errors accumulate; financial-grade precision required.
**Impact**: Bundle size + performance; cache factor resolutions; benchmark early.
**Reversibility**: Low — pervasive in calculation engine.

### 14. No Fake Compliance Terminology (ADR-014)
**Decision**: Never claim "compliant"; use "aligned", "partially aligned", "supports", "ready for", "not yet supported".
**Rationale**: Implementation has fundamental gaps; legal/reputational risk.
**Impact**: Compliance Matrix per framework; code review enforcement; marketing constraint.
**Reversibility**: High — documentation/policy only.

### 15. Phase Gates with Evidence (ADR-015)
**Decision**: No phase advancement without all 7 gates passing (functional, testing, security, data, performance, docs, verification, git).
**Rationale**: 25 phases; risk of "done" without verification.
**Impact**: Slower velocity; TPM enforcement; milestone reports mandatory.
**Reversibility**: High — process only.

---

## Decision Template for Future Use

```markdown
## YYYY-MM-DD: [Decision Title]

**Decision**: [What was decided]
**ADR Reference**: ADR-XXX
**Context**: [Why this decision was needed]
**Alternatives Considered**: [Other options evaluated]
**Rationale**: [Why this option chosen]
**Impact**: [Positive/negative consequences]
**Reversibility**: [Low/Medium/High — how hard to undo]
**Phase**: [Target phase]
**Owner**: [Decision owner]
**Review Date**: [When to revisit]
```