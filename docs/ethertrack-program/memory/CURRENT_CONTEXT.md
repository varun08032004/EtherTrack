# Current Context — EtherTrack Emissions Program

**Last Updated**: 2026-08-24
**Current Phase**: Phase 1 — Canonical Carbon Accounting Domain Model
**Current Milestone**: Domain model designed, migrations created, documentation complete
**Active Branch**: main (commit `fc7549f0`)

## What Was Just Completed (Phase 1)

1. **Domain Model Designed** — Complete GHGP-compliant organizational and operational boundary model
2. **4 Migrations Created** — 029_organizations_hierarchy, 030_facilities_assets_sources, 031_reporting_periods_base_years, 032_activity_data_enhancements
3. **Documentation Complete** — ARCHITECTURE.md (system architecture), DOMAIN_MODEL.md (domain model)
4. **15 ADRs Recorded** — All architectural decisions documented

## Current State Summary

| Metric | Value |
|--------|-------|
| Audit Readiness | 38/100 (baseline) |
| Carbon-Accounting Maturity | 25/100 (baseline) |
| Test Coverage (emissions) | 0% |
| Calculation Pathways | 6 (4 bypass canonical engine) |
| Hardcoded Factor Map | YES (routes/emissions.js) |
| Factor Versioning Enforced | NO |
| Org Boundary Model | **Designed** (migrations ready) |
| Facility Registry | **Designed** (migrations ready) |
| Scope 3 Methods | Categories only, no implementation |
| Uncertainty Engine | Schema only, unused |

## Immediate Next Actions

1. **Commit Phase 1** — Git commit with migrations + documentation
2. **Begin Phase 2** — Emission Factor Registry (enhanced CRUD, version resolution, seed data)
3. **Verify migration syntax** — Run migration validation

## Key Files to Reference

- `docs/ethertrack-program/ARCHITECTURE.md` — System architecture
- `docs/ethertrack-program/DOMAIN_MODEL.md` — Domain model
- `docs/ethertrack-program/KNOWN_GAPS.md` — 33 verified gaps with IDs
- `docs/ethertrack-program/KNOWN_RISKS.md` — 30 risks with mitigation
- `docs/ethertrack-program/DECISION_LOG.md` — 15 ADRs
- `docs/ethertrack-program/PHASE_STATUS.md` — Phase tracker

## Blockers / Open Questions

- **Open**: `emission_activities` table schema in Supabase — need direct query before migration run
- **Open**: decimal.js vs BigInt for precision — ADR-013 says decimal.js (benchmark planned Phase 4)
- **Open**: Migration strategy for existing `emission_reports` data to new ledger

## Git Status

- Baseline commit: `fc7549f0` (Phase 0 baseline)
- Working tree: **Has new migration files + documentation**
- Ready for Phase 1 commit