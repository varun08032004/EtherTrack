# Next Actions — EtherTrack Emissions Program

## Immediate (Phase 0 Completion)

- [ ] **Commit Phase 0 documentation to Git**
  - All files in `docs/ethertrack-program/` and `docs/ethertrack-program/memory/`
  - Commit message per COMPLETED_WORK.md
  - Tag as `phase-0-baseline`

- [ ] **Verify existing test suite still passes**
  - Run `npm test` in ethertrack-backend
  - Confirm 5/5 financial invariant tests pass
  - No regressions from documentation changes

## Phase 1: Canonical Carbon Accounting Domain Model (Week 1-2)

### Week 1: Domain Design
- [ ] Design Organization hierarchy tables
  - `organizations` (root entity)
  - `business_units` (subsidiaries, divisions)
  - `consolidation_approaches` (equity_share, financial_control, operational_control)
- [ ] Design Facility/Asset/Source registry
  - `facilities` (physical locations)
  - `assets` (equipment, buildings, vehicles)
  - `emission_sources` (specific emission points with methodology mapping)
- [ ] Define Reporting Period / Base Year model
  - `reporting_periods` (start/end, status)
  - `base_years` (year, recalculation_policy, structural_change_triggers)
- [ ] Define Activity Data model
  - Normalized activity records separate from calculated emissions
  - Quality tier (MEASURED/ESTIMATED/DERIVED/ASSUMED)
  - Evidence linkage (FK to emission_evidence)
- [ ] Document in `ARCHITECTURE.md` and `DOMAIN_MODEL.md`

### Week 2: Schema & Migration
- [ ] Create migration files for new tables
- [ ] Add foreign keys to existing `emission_activities` (facility_id, source_id, quality_tier)
- [ ] Plan data migration for existing emissions data
- [ ] Run migration on staging; validate
- [ ] Update `db/schema.sql` with new tables

### Phase 1 Gate Requirements
- [ ] Domain model documented and reviewed
- [ ] Migration tested on production-scale snapshot
- [ ] Rollback script tested
- [ ] No breaking changes to marketplace functionality

## Phase 2: Emission Factor Registry (Week 3-4)

### Week 3: Factor Registry Enhancement
- [ ] Enhance `emission_factors` schema (gas_composition, gwp_basis, allocation_rules)
- [ ] Implement `FactorResolutionService` with point-in-time lookup
- [ ] Build factor CRUD API (admin + org-specific factors)
- [ ] Implement factor approval workflow (draft → review → approved)
- [ ] Add factor search by activity, geography, date, methodology

### Week 4: Authoritative Factor Sets & Migration
- [ ] Seed CEA V20.0+ (annual), IPCC 2006/2019, DEFRA 2022/2024, BEE PAT
- [ ] Add EXIOBASE/EEIO factors for spend-based Scope 3
- [ ] Implement factor deprecation/replacement with migration tracking
- [ ] Add factor provenance tracking (source document, URL, review date)
- [ ] Migrate existing hardcoded factors to DB

### Phase 2 Gate Requirements
- [ ] `calculateCO2e` reads `emission_factor_versions` for historical dates
- [ ] All factor resolution goes through `FactorResolutionService`
- [ ] `SERVER_EF` hardcoded map removed from `routes/emissions.js`
- [ ] Factor version stored on every calculation

## Phase 3: Unit & Normalization Engine (Week 5)

- [ ] Define unit taxonomy (energy, mass, volume, distance, area, monetary)
- [ ] Implement conversion service (only scientifically valid conversions)
- [ ] Add unit validation (reject invalid combinations)
- [ ] Handle compound units (tCO2/kWh, kg/km, etc.)
- [ ] Version conversion rules for historical reproducibility
- [ ] Comprehensive unit tests

## Phase 4: Deterministic Calculation Engine (Week 6-8)

### Week 6: Engine Core
- [ ] Define canonical engine interface
- [ ] Integrate decimal.js for high-precision arithmetic
- [ ] Implement Scope 1 calculations (stationary, mobile, fugitive, process, biogenic)
- [ ] Property-based tests: same input → same output

### Week 7: Scope 2 & 3 Core
- [ ] Implement Scope 2 location-based (grid factors + T&D)
- [ ] Implement Scope 2 market-based (instrument allocation + residual mix)
- [ ] Implement Scope 3 category skeletons with methodology selection

### Week 8: Uncertainty & Provenance
- [ ] Implement uncertainty propagation (analytical + Monte Carlo)
- [ ] Build calculation provenance (formula, inputs, factor, methodology, version)
- [ ] Add engine versioning (semantic versioning)

## Phase 5: Migrate All Ingestion Pathways (Week 9-10)

- [ ] Manual Entry: frontend preview → backend canonical engine
- [ ] AI Parser: extracted data → canonical engine
- [ ] CSV Import: validated rows → canonical engine
- [ ] Calculation API: harden existing engine usage
- [ ] Bulk Calculation API: harden existing engine usage
- [ ] Report Generation: recalculate from ledger, not client data
- [ ] Add idempotency keys to `/log` and `/bulk` endpoints

## Recurring Actions (Every Milestone)

- [ ] Run full test suite (unit + integration + regression)
- [ ] Security review (authorization, tenant isolation, input validation)
- [ ] Performance benchmarks
- [ ] Update documentation (architecture, API, DB, runbook)
- [ ] Update program memory files
- [ ] Milestone report with commit hash
- [ ] Phase gate checklist verification

## This Week's Priority

1. **Commit Phase 0 docs** → Git
2. **Run tests** → Verify no regression
3. **Start Phase 1 domain design** → Organization hierarchy tables