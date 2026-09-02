# Changelog — EtherTrack Emissions Program

All notable changes to the emissions platform are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- **Milestone 4.5: Provenance & Deterministic Calculation Hash Hardening**:
  - **HashService** (`src/services/calculationEngine/hashService.ts`): Canonicalization, deterministic hashing (SHA-256), tamper verification
    - `canonicalizeInput()` / `canonicalizeCalculation()` — Sorted, deterministic canonical representations
    - `hashCanonicalInput()` / `hashCanonicalCalculation()` — SHA-256 with stable key ordering
    - `generateHashes()` — Generates both `inputHash` and `calculationHash`
    - `verifyHashes()` — Tamper detection by recomputing and comparing
    - `sortObjectKeys()` — Deep key sorting for deterministic JSON
  - **Engine Integration**: All 7 calculation methods (ACTIVITY_FACTOR, MASS_BALANCE, STOICHIOMETRIC, FUEL_ANALYSIS, SPEND_BASED, SUPPLIER_SPECIFIC, ALLOCATION) now use HashService
  - **Tamper-Evident Storage**: Added `input_hash` column to `emission_calculations` (migration 040); both `inputHash` and `calculationHash` persisted
  - **Recalculation Lineage**: `emission_calculation_recalculations` table tracks original/new calculation IDs, reason, changed fields (JSONB)
  - **Provenance Completeness**: Factor details, unit conversion, methodology, engine, allocation, timestamps all captured
  - **Formula Version Propagation**: Fixed hardcoded '1.0.0' — now uses `request.formulaVersion` throughout
  - **Test Suite** (`src/tests/manual/test-provenance-hash.ts`): 29 tests covering canonicalization, hashing, verification, storage, lineage, provenance, edge cases
- **Milestone 4.4: Factor/Version/Methodology Pinning Hardening**:
  - Explicit factor version pinning (MODE A) with full validation
  - Automatic resolution with pinning (MODE B)
  - Methodology version pinning with database validation
  - Formula version pinning with database validation
  - Engine version recorded in every calculation
  - Idempotency with version awareness (`IDEMPOTENCY_VERSION_CONFLICT`)
  - Historical reproducibility with pinned versions
  - 39 pinning tests, 53 precision tests, 11 integration tests (103 total)

### Changed
- `src/services/calculationEngine/CalculationEngine.ts` — Refactored to use HashService, removed legacy hash methods, fixed formulaVersion propagation
- `src/services/calculationEngine/hashService.ts` — NEW: HashService module
- `src/services/calculationEngine/index.ts` — Export HashService and types
- `src/services/calculationEngine/domain.ts` — Formula version now correctly propagated
- `db/migrations/040_add_input_hash.sql` — Added input_hash column

### Fixed
- Fixed hardcoded formulaVersion '1.0.0' in all calculation methods — now uses request.formulaVersion
- Fixed idempotency check to handle auto-resolved factor versions (two-phase check)
- Fixed methodology version comparison in idempotency (now uses version string from methodology_versions table)

## [1.0.0-milestone-2.3] — 2026-08-24

### Added
- **Factor CRUD API** (`/api/emission-factors`):
  - `GET /` — List factors with filters (category, scope, geography, status, etc.)
  - `GET /:factorCode` — Get factor with version history
  - `POST /` — Create draft factor (admin/org)
  - `PATCH /:factorCode` — Update draft factor
  - `POST /:factorCode/versions` — Create new version
  - `POST /:factorCode/submit` — Submit for review
  - `POST /:factorCode/approve` — Approve factor
  - `POST /:factorCode/activate` — Activate factor
  - `POST /:factorCode/supersede` — Supersede factor
  - `POST /:factorCode/retire` — Retire factor
  - `POST /:factorCode/reject` — Reject factor
  - `GET /:factorCode/history` — Full audit trail with versions and audit log
- **Factor Lifecycle State Machine**:
  - `DRAFT` → `PENDING_REVIEW` → `APPROVED` → `ACTIVE` → `SUPERSEDED` → `RETIRED`
  - `REJECTED` (from any state, can return to `DRAFT`)
- **Role-based Transitions**:
  - `submitter`: `DRAFT` → `PENDING_REVIEW`, `REJECTED` → `DRAFT`
  - `reviewer`: `PENDING_REVIEW` → `APPROVED` / `REJECTED`
  - `approver`: `APPROVED` → `ACTIVE`, `REJECTED` → `DRAFT`
  - `admin`: Full access + `SUPERSEDED` / `RETIRED`
- **Approval Workflow**: Submitter → Reviewer → Approver
- **Version Management**: Create new versions with effective dates; automatic base factor update
- **Authorization**: Role-based (submitter, reviewer, approver, admin); org-scoped custom factors
- **Mounted at** `/api/emission-factors`
- **Git Commit**: `98f479cd` — "feat(factor-registry): Milestone 2.3a — Factor CRUD API with lifecycle and approval workflow"

### Changed
- None

### Fixed
- Fixed duplicate `USER_PROVIDED` and `IPCC_2019` entries in source priority map
- Fixed `require('decimal.js')` to use imported `Decimal` in `FactorResolutionService`

## [1.0.0-milestone-2.2] — 2026-08-24

### Added
- **FactorResolutionService** (`src/services/factorResolutionService.ts`):
  - Point-in-time factor version resolution
  - Deterministic resolution algorithm with geography, scope, methodology, unit, lifecycle filters
  - Source precedence hierarchy (USER_PROVIDED > CEA > BEE > IPCC > DEFRA > GHG_PROTOCOL > CUSTOM)
  - Unit compatibility checking (energy, volume, mass, gasVolume, distance groups)
  - Geographic precedence (exact region > country > global)
  - Lifecycle state enforcement (ACTIVE/APPROVED for new, SUPERSEDED for historical)
  - Ambiguity detection with safe failure (AMBIGUOUS_FACTOR_RESOLUTION)
  - Version pinning with full provenance in result
- Added `decimal.js` dependency for high-precision arithmetic
- Removed duplicate `USER_PROVIDED` and `IPCC_2019` entries from source priority
- Fixed `require('decimal.js')` to use imported `Decimal`
- **Git Commit**: `20978d95` — "feat(factor-registry): Milestone 2.2 — FactorResolutionService with point-in-time resolution"

### Changed
- None

### Fixed
- None

## [1.0.0-milestone-2.1] — 2026-08-24

### Added
- Verified existing `emission_factors` table schema (migration 013)
- Verified `emission_factor_versions` table exists but is **never read** by `calculateCO2e()`
- Documented complete `emission_factors` schema with all columns
- Identified 35+ seeded factors (CEA V20.0, IPCC 2006, DEFRA 2024, BEE PAT)
- Identified `emission_factor_source` ENUM with 9 sources
- Verified `methodology_templates` and `activity_categories` tables exist
- Documented `emission_factor_library.ts` methods: `getFactorsForActivity`, `getFactorByCode`, `calculateCO2e`, `getMethodologyTemplate`, `validateActivityData`, `seedDefaultFactors`, `seedMethodologyTemplates`
- Identified hardcoded `SERVER_EF` map in `routes/emissions.js:168-181` (13 factors)
- Found unit inconsistency: DB stores tCO2/unit, frontend uses kgCO2e/unit (1000x difference)
- Verified 6 calculation pathways, 4 bypass canonical engine
- Verified Phase 1 migrations (029-032) committed
- Migration validation runs but has pre-existing strict version format issue

### Changed
- `docs/ethertrack-program/PHASE_STATUS.md` — Milestone 2.1 marked complete
- `docs/ethertrack-program/CURRENT_STATE.md` — Updated with complete factor registry analysis
- `docs/ethertrack-program/KNOWN_GAPS.md` — Milestone 2.1 marked complete
- `docs/ethertrack-program/PHASE_STATUS.md` — Milestone 2.1 marked complete
- `docs/ethertrack-program/DECISION_LOG.md` — 15 ADRs recorded

### Fixed
- None

## [1.0.0-milestone-1.0] — 2026-08-24

### Added
- **Phase 1 Domain Model** — Canonical GHGP-compliant organizational and operational boundaries
- **4 Migrations Created**:
  - `029_organizations_hierarchy.sql` — Organizations, BUs, consolidation approaches (equity/financial/operational control), hierarchy closure
  - `030_facilities_assets_sources.sql` — Facilities, assets, emission sources, source-activity mapping
  - `031_reporting_periods_base_years.sql` — Reporting periods, base years, recalculation log, structural changes
  - `032_activity_data_enhancements.sql` — Quality tiers (MEASURED/ESTIMATED/DERIVED/ASSUMED), evidence types, enhanced emission_activities/evidence/calculations
- **Documentation**:
  - `ARCHITECTURE.md` — System architecture, component architecture, data flow, API surface, security, deployment
  - `DOMAIN_MODEL.md` — Domain entities, relationships, GHGP compliance mapping, migration summary
- **12 ADRs Applied in Domain Model**:
  - ADR-004: Organizational Boundaries → Migration 029
  - ADR-005: Evidence Linkage → Migration 032
  - ADR-006: Data Quality Classification → Migration 032 (data_quality_tiers)
  - ADR-007: Market-Based Scope 2 → Phase 9 design
  - ADR-008: Scope 3 Per-Category → Phase 10 design
  - ADR-009: Uncertainty Engine → Phase 14 design
  - ADR-010: Reporting Structured Data → Phase 15 design
  - ADR-011: India Regulatory Layer → Phase 16 design
  - ADR-012: Verification Workflow → Phase 17 design
  - ADR-013: Decimal Arithmetic → Phase 4 design
  - ADR-014: No Fake Compliance → All phases
  - ADR-015: Phase Gates → Phase 0 enforcement

### Changed
- None

### Fixed
- None

## [1.0.0-milestone-0.0] — 2026-08-24

### Added
- **Phase 0: Program Initialization**:
  - Repository inspection & audit verification
  - 33 verified gaps (6 P0, 9 P1, 10 P2, 8 P3)
  - 15 Architecture Decision Records (ADR-001 through ADR-015)
  - Persistent program memory structure (13 files)
- **Baseline Audit Scores**:
  - Audit Readiness: 38/100
  - Carbon-Accounting Maturity: 25/100
  - Audit Maturity: 30/100
  - Reporting Maturity: 45/100
  - India Readiness: 40/100
  - International Readiness: 20/100
  - Competitive Maturity: 15/100
- **Documentation Created**:
  - `PROGRAM_MASTER.md` — Program overview, 25 phases, principles, gates
  - `CURRENT_STATE.md` — Repository state, API, workflows, gaps
  - `PHASE_STATUS.md` — Phase tracker with task breakdown
  - `KNOWN_GAPS.md` — 33 verified gaps with resolution tracking
  - `KNOWN_RISKS.md` — 30 risks with likelihood/impact/mitigation
  - `DECISION_LOG.md` — 15 ADRs
  - Memory files: `CURRENT_CONTEXT.md`, `COMPLETED_WORK.md`, `NEXT_ACTIONS.md`, `IMPORTANT_DECISIONS.md`, `FAILED_APPROACHES.md`, `OPEN_QUESTIONS.md`, `DO_NOT_REPEAT.md`
- **15 Architecture Decision Records** (ADR-001 through ADR-015)
- **Baseline Git Commit**: `fc7549f0` — "docs(program): Phase 0 baseline — audit verification, architecture decisions, program initialization"
- **Tests Verified**: 5/5 financial invariant tests passing

### Changed
- None

### Fixed
- None

---

## Baseline — 2026-08-24

### Baseline State (commit `10614cae`)

- **Repository**: EtherTrack carbon credit marketplace with basic emission tracking
- **Audit Readiness**: 38/100
- **Carbon-Accounting Maturity**: 25/100
- **Test Coverage (emissions)**: 0%
- **Calculation Pathways**: 6 (4 bypass canonical engine)
- **Hardcoded Factor Map**: YES (`routes/emissions.js:168-181`)
- **Factor Versioning Enforced**: NO
- **Org Boundary Model**: Single `org_id` only
- **Facility Registry**: Missing
- **Scope 3 Methods**: Categories only, no implementation
- **Uncertainty Engine**: Schema only, unused
- **Test Coverage (emissions)**: 0%

### Known P0 Defects (Verified)
1. Multiple calculation pathways (6) with different factor sources
2. Hardcoded `SERVER_EF` map in `routes/emissions.js:168-181`
3. Factor versioning not enforced in `emissionFactorLibrary.ts:145-153`
4. `emission_factor_versions` table created but never read
5. Unit inconsistency in EF map (kg vs t)
6. No centralized canonical calculation engine

### Known P1 Gaps (Verified)
7. No organizational boundary model
8. No facility/asset registry
9. No operational emission-source registry
10. Weak Scope 2 market-based (no instrument tracking)
11. Weak Scope 3 methodology
12. No uncertainty propagation
13. Weak base year management
14. Evidence not linked to activities
15. No M/E/D/A classification

---

**Legend**: 
- ✅ = Completed
- 🔄 = In Progress
- ⏳ = Planned
- 📝 = Documented
- 🐛 = Fixed