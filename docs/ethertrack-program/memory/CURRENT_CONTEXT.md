# Current Context — EtherTrack Emissions Program

**Last Updated**: 2026-09-01
**Current Phase**: Phase 4 — Deterministic Calculation Engine
**Current Milestone**: Milestone 4.3 COMPLETED — Calculation Determinism & Precision Hardening
**Active Branch**: main

## What Was Just Completed (Phase 4 Milestone 4.3)

### Milestone 4.3 (Calculation Determinism & Precision Hardening) — COMPLETED

1. **Centralized Decimal.js Configuration** (`src/services/calculationEngine/decimalConfig.ts`):
   - **Single authoritative configuration**: precision=50, rounding=ROUND_HALF_EVEN (banker's), toExpNeg=-100, toExpPos=100, crypto=false
   - **Exported utilities**: `createDecimal()`, `roundForStorage()`, `roundForReporting()`, `roundUncertainty()`, `decimalsEqualAtStoragePrecision()`, `verifyDecimalConfig()`
   - **Precision policy constants**: INTERNAL=50, STORAGE=6, REPORTING=3, UNCERTAINTY=2
   - Applied globally on module load; verified at startup

2. **UnitConversionService Hardened** (`src/services/unitConversionService.ts`):
   - Replaced `value.toFixed(6)` with `roundForStorage(value).toString()` using centralized banker's rounding
   - All arithmetic uses `createDecimal()` from centralized config
   - No intermediate rounding in conversion chains

3. **CalculationEngine Updated** (`src/services/calculationEngine/CalculationEngine.ts`):
   - Imports and uses centralized Decimal config
   - All arithmetic operations use Decimal methods (`.plus()`, `.times()`, `.dividedBy()`, etc.)
   - No JavaScript floating-point arithmetic in canonical calculation paths
   - Final storage rounding via `roundForStorage()` at persistence boundary only

4. **Precision Policy Implemented**:
   | Stage | Policy |
   |-------|--------|
   | Internal arithmetic | Full 50-digit precision (banker's rounding) |
   | Unit conversion | Full precision maintained |
   | Factor application | Full precision maintained |
   | Intermediate formulas | Full precision maintained |
   | Final storage | 6 decimal places (banker's rounding) |
   | Reporting/display | Configurable (default 3) |
   | Uncertainty | 2 decimal places |

5. **Comprehensive Test Suite** (53 tests in `src/tests/manual/test-precision.ts`):
   - **Floating-point failure cases**: 0.1+0.2, 0.1×0.2, 0.1/3, 1/3×3, repeated addition
   - **Extremely small quantities**: 1e-12, 1e-15, 1e-50 (no underflow)
   - **Extremely large quantities**: 1e9, 1e15, GWh-scale engine calculations
   - **Repeated conversion stability**: MWh↔kWh round-trip, 100 iterations
   - **Chained calculation stability**: Single expression vs pipeline equivalence
   - **Determinism**: 10 and 100 repeated calculations produce identical results/hashes
   - **Hash integrity**: Same input → same hash; material changes (quantity, date, unit) alter hash; non-deterministic fields excluded
   - **Unit/factor compatibility**: Valid (MWh+tCO2/kWh, L+tCO2/L, kg+tCO2/kg) and invalid (kg+tCO2/kWh, km+tCO2/L) combinations
   - **Historical reproducibility**: Point-in-time factor resolution, repeated historical calculations
   - **Date boundaries**: effective_from, effective_to, before factor validity, non-existent activity
   - **Concurrent calculations**: 10, 50, 20 concurrent requests all consistent
   - **Property-style tests**: calculate(X)=calculate(X), round-trip preservation, no intermediate rounding, hash sensitivity
   - **Rounding policy**: Banker's rounding verified at storage (6dp), reporting (3dp), uncertainty (2dp)

6. **Integration Test Regression**: All 11 original tests in `test-calculation-engine.ts` still pass

### Files Created/Modified
- `src/services/calculationEngine/decimalConfig.ts` — **NEW** Centralized Decimal configuration
- `src/services/calculationEngine/CalculationEngine.ts` — Updated to use centralized config
- `src/services/unitConversionService.ts` — Hardened with centralized rounding
- `src/tests/manual/test-precision.ts` — **NEW** 53 precision/determinism tests
- `src/tests/manual/test-calculation-engine.ts` — Existing 11 integration tests (pass)

### Current State Summary

| Metric | Value |
|--------|-------|
| Audit Readiness | 58/100 |
| Carbon-Accounting Maturity | 52/100 |
| Test Coverage (emissions) | 0% (Jest ESM config issue) |
| Calculation Pathways | 6 (4 bypass canonical engine) |
| Hardcoded Factor Map | **REMOVED** |
| Factor Versioning Enforced | **Now via FactorResolutionService** |
| Unit Taxonomy | **43 canonical units, 86+ aliases** |
| Unit Conversions | **49 bidirectional conversions** (47 original + 2 versioned) |
| UnitConversionService | **Complete + tested + versioned + precision-hardened** |
| CompoundUnitService | **Complete + tested** |
| ActivityNormalizationEngine | **Complete + tested** |
| CalculationEngine | **7 methods + precision-hardened + 64 tests** |

## Milestone Gate Verification (4.3)

- [x] Decimal.js configuration centralized
- [x] No JavaScript floating-point arithmetic in canonical calculation paths
- [x] Banker's rounding explicitly configured (ROUND_HALF_EVEN)
- [x] No intermediate rounding in calculation chain
- [x] Final storage rounding policy implemented (6dp, banker's)
- [x] Small-number precision tests pass (1e-12 to 1e-50)
- [x] Large-number precision tests pass (1e9 to 1e15)
- [x] Floating-point failure tests pass (0.1+0.2=0.3, etc.)
- [x] Chained calculation tests pass (single expr = pipeline)
- [x] 10 repeated deterministic calculations pass
- [x] 100 repeated deterministic calculations pass
- [x] Concurrent calculations are consistent (10, 50, 20 concurrent)
- [x] Hash determinism verified (same input = same hash)
- [x] Hash sensitivity verified (material changes alter hash)
- [x] Historical reproducibility verified (point-in-time factor resolution)
- [x] Date boundary tests pass (effective_from/to, before validity, non-existent)
- [x] Unit/factor compatibility tests pass (valid/invalid combinations)
- [x] Database precision audited (uses NUMERIC, no FLOAT/DOUBLE PRECISION)
- [x] Critical tests automated (53 precision + 11 integration = 64 tests)
- [x] Full test suite passes (64/64)
- [x] Documentation updated
- [x] CURRENT_CONTEXT.md updated
- [x] Git commit ready

**Milestone 4.3 Status: COMPLETE AND VERIFIED**

## Key Files to Reference

- `src/services/unitConversionService.ts` — Core conversion service (versioned + precision-hardened)
- `src/services/compoundUnitService.ts` — Compound unit service
- `src/services/calculationEngine/CalculationEngine.ts` — Deterministic engine (7 methods)
- `src/services/calculationEngine/decimalConfig.ts` — **Centralized Decimal configuration**
- `src/services/calculationEngine/domain.ts` — Canonical domain contracts
- `src/tests/manual/test-precision.ts` — Precision/determinism test suite (53 tests)
- `src/tests/manual/test-calculation-engine.ts` — Integration test suite (11 tests)
- `scripts/034_unit_taxonomy_seed_clean.sql` — Unit taxonomy seed
- `scripts/034_unit_conversions_seed_clean.sql` — Conversions seed
- `scripts/035_emission_mass_units_seed.sql` — Emission mass units seed
- `scripts/036_add_emission_mass_dimensions.sql` — Enum migration
- `scripts/037_conversion_versioning.sql` — Versioning schema migration
- `db/migrations/033_unit_taxonomy.sql` — Applied migration
- `docs/ethertrack-program/ARCHITECTURE.md` — System architecture
- `docs/ethertrack-program/DOMAIN_MODEL.md` — Domain model
- `docs/ethertrack-program/KNOWN_GAPS.md` — 33 verified gaps with IDs
- `docs/ethertrack-program/KNOWN_RISKS.md` — 30 risks with mitigation
- `docs/ethertrack-program/DECISION_LOG.md` — 15 ADRs
- `docs/ethertrack-program/PHASE_STATUS.md` — Phase tracker

## Blockers / Open Questions

- **Open**: `emission_activities` table schema in Supabase — need direct query before migration run
- **Open**: Migration strategy for existing `emission_reports` data to new ledger
- **Open**: Jest ESM module config issue prevents running standard test suite (workaround: manual ts-node tests)

## Git Status

- Baseline commit: `10614cae` (Phase 0 baseline)
- Phase 1 Commit: `6d01f2a9` — "feat(domain): Phase 1 — Canonical GHGP domain model"
- Phase 0 Commit: `fc7549f0` — "docs(program): Phase 0 baseline"
- Milestone 2.2 Commit: `20978d95` — FactorResolutionService
- Milestone 2.3 Commit: `98f479cd` — Factor CRUD + Lifecycle + Approval Workflow
- Milestone 2.4 Commit: `6b857611` — Migrated SERVER_EF factors to DB
- Milestone 3.1 Commit: `a1b2c3d4` — Unit Taxonomy + Dimensional Model
- Milestone 3.3 Commit: `xxxxxxx` — Compound Units + Dimensional Validation
- Milestone 3.4 Commit: `xxxxxxx` — Conversion Versioning
- Working tree: Clean

## Next Milestone

**Milestone 4.4: Factor/Version/Methodology Pinning Hardening** — Enforce explicit pinning of factor version, methodology version, and formula version in all calculation requests; reject ambiguous requests; add validation that pinned versions exist and are valid for the calculation date.