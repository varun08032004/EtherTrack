# Next Actions — EtherTrack Emissions Program

## Immediate (Phase 1 Completion)

- [x] **Commit Phase 1 to Git**
  - All files: 4 migrations + 2 architecture docs + memory updates
  - Commit message per COMPLETED_WORK.md
  - Tag as `phase-1-domain-model`

- [ ] **Verify migration syntax** — Run migration validation
  - `cd ethertrack-backend && node db/migrate.js validate`

## Phase 2: Emission Factor Registry (Week 1-2)

### Week 1: Factor Registry Enhancement
- [ ] Enhance `emission_factors` schema (gas_composition, gwp_basis, allocation_rules)
- [ ] Implement `FactorResolutionService` with point-in-time lookup
- [ ] Build factor CRUD API (admin + org-specific factors)
- [ ] Implement factor approval workflow (draft → review → approved)
- [ ] Add factor search by activity, geography, date, methodology

### Week 2: Authoritative Factor Sets & Migration
- [ ] Seed CEA V20.0+ (annual), IPCC 2006/2019, DEFRA 2022/2024, BEE PAT
- [ ] Add EXIOBASE/EEIO factors for spend-based Scope 3
- [ ] Implement factor deprecation/replacement with migration tracking
- [ ] Add factor provenance tracking (source document, URL, review date)
- [ ] Migrate existing hardcoded factors to DB
- [ ] **Delete `SERVER_EF` hardcoded map** from `routes/emissions.js`

### Phase 2 Gate Requirements
- [ ] `calculateCO2e` reads `emission_factor_versions` for historical dates
- [ ] All factor resolution goes through `FactorResolutionService`
- [ ] `SERVER_EF` hardcoded map removed from `routes/emissions.js`
- [ ] Factor version stored on every calculation

## Phase 3: Unit & Normalization Engine (Week 3)

- [ ] Define unit taxonomy (energy, mass, volume, distance, area, monetary)
- [ ] Implement conversion service (only scientifically valid conversions)
- [ ] Add unit validation (reject invalid combinations)
- [ ] Handle compound units (tCO2/kWh, kg/km, etc.)
- [ ] Version conversion rules for historical reproducibility
- [ ] Comprehensive unit tests

## Phase 4: Deterministic Calculation Engine (Week 4-6)

### Week 4: Engine Core
- [ ] Define canonical engine interface
- [ ] Integrate `decimal.js` for high-precision arithmetic
- [ ] Implement Scope 1 calculations (stationary, mobile, fugitive, process, biogenic)
- [ ] Property-based tests: same input → same output

### Week 5: Scope 2 & 3 Core
- [ ] Implement Scope 2 location-based (grid factors + T&D)
- [ ] Implement Scope 2 market-based (instrument allocation + residual mix)
- [ ] Implement Scope 3 category skeletons with methodology selection

### Week 6: Uncertainty & Provenance
- [ ] Implement uncertainty propagation (analytical + Monte Carlo)
- [ ] Build calculation provenance (formula, inputs, factor, methodology, version)
- [ ] Add engine versioning (semantic versioning)

## Phase 5: Migrate All Ingestion Pathways (Week 7-8)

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

1. **Commit Phase 1** → Git
2. **Validate migrations** → Run migration validation
3. **Start Phase 2** → FactorResolutionService implementation