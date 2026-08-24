# Current Context — EtherTrack Emissions Program

**Last Updated**: 2026-08-24
**Current Phase**: Phase 0 — Program Initialization
**Current Milestone**: Baseline documentation complete
**Active Branch**: main (commit `10614cae`)

## What Was Just Completed

1. **Repository inspection** — Full walkthrough of backend, frontend, database, tests
2. **Audit findings verification** — All P0/P1 findings confirmed against actual code
3. **Baseline documentation** — Created PROGRAM_MASTER.md, CURRENT_STATE.md, PHASE_STATUS.md, KNOWN_GAPS.md, KNOWN_RISKS.md, DECISION_LOG.md
4. **Architecture decisions recorded** — 15 ADRs covering calculation engine, factor versioning, units, boundaries, evidence, quality, Scope 2/3, uncertainty, reporting, regulatory, verification, decimal arithmetic, compliance terminology, phase gates

## Current State Summary

| Metric | Value |
|--------|-------|
| Audit Readiness | 38/100 |
| Carbon-Accounting Maturity | 25/100 |
| Test Coverage (emissions) | 0% |
| Calculation Pathways | 6 (4 bypass canonical engine) |
| Hardcoded Factor Map | YES (routes/emissions.js) |
| Factor Versioning Enforced | NO |
| Org Boundary Model | Single org_id only |
| Facility Registry | Missing |
| Scope 3 Methods | Categories only, no implementation |
| Uncertainty Engine | Schema only, unused |

## Immediate Next Actions

1. **Complete Phase 0** — Commit documentation to Git, tag baseline
2. **Begin Phase 1** — Design canonical domain model (Organization → Facility → Source)
3. **Run existing tests** — Verify financial invariants still pass

## Key Files to Reference

- `docs/ethertrack-program/PROGRAM_MASTER.md` — Program overview, phases, principles
- `docs/ethertrack-program/CURRENT_STATE.md` — Repository state, API, workflows, gaps
- `docs/ethertrack-program/KNOWN_GAPS.md` — 33 verified gaps with IDs
- `docs/ethertrack-program/KNOWN_RISKS.md` — 30 risks with mitigation
- `docs/ethertrack-program/DECISION_LOG.md` — 15 ADRs
- `docs/ethertrack-program/PHASE_STATUS.md` — Phase tracker

## Blockers / Open Questions

- **Open**: `emission_activities` table exists in Supabase but not in migrations — need to verify schema and add to version control
- **Open**: Decision on decimal.js vs native BigInt for precision — ADR-013 says decimal.js
- **Open**: Migration strategy for existing `emission_reports` data to new ledger

## Git Status

- Baseline commit: `10614cae` (clean main branch)
- Working tree: clean
- No uncommitted changes
- Ready for Phase 0 commit