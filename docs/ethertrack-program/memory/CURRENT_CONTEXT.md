# Current Context — EtherTrack Emissions Program

**Last Updated**: 2026-09-03
**Current Phase**: Phase 4 — Deterministic Calculation Engine
**Current Milestone**: Milestone 4.6 COMPLETED — Calculation Persistence, Immutable History & Recalculation Workflow
**Active Branch**: main

## What Was Just Completed (Phase 4 Milestone 4.6)

### Milestone 4.6 (Calculation Persistence, Immutable History & Recalculation Workflow) — COMPLETED

1. **Transactional Persistence with Lifecycle States**:
   - Calculation lifecycle: `REQUESTED` → `VALIDATING` → `CALCULATING` → `SUCCESS` / `FAILED`
   - All validations (methodology, formula, factor pinning, unit) run BEFORE persistence
   - Records created in `REQUESTED` state, updated through lifecycle
   - Failed calculations preserved with error codes/messages

2. **Immutable SUCCESS Calculations**:
   - PostgreSQL trigger `trg_prevent_calculation_mutation` on `emission_calculations`
   - Blocks UPDATE/DELETE on records with `status = 'SUCCESS'`
   - 35 immutable fields protected (quantity, factor, methodology, formula, hashes, provenance, etc.)
   - Non-SUCCESS records can be updated/deleted normally

3. **Database-Level Idempotency**:
   - Unique constraint: `UNIQUE (idempotency_key, org_id)` on `emission_calculations`
   - Two-phase idempotency check:
     - Phase 1: Pre-factor-resolution (methodology, formula, engine versions)
     - Phase 2: Post-factor-resolution (resolved factor version)
   - Race-condition safe: DB unique constraint + application-level check

4. **Recalculation Lineage**:
   - `emission_calculation_recalculations` table tracks: original_id, new_id, reason, changed_by, changed_at, changed_fields (JSONB), trigger_type
   - `recalculate()` method creates new immutable record linked to original
   - Changed fields tracked in JSONB for audit trail

5. **Audit Events**:
   - `calculation_audit_events` table with event types: CREATED, VALIDATING, CALCULATING, COMPLETED, FAILED, RECALCULATED, INTEGRITY_VERIFIED/FAILED
   - Actor tracking (user/system), metadata JSONB

6. **Provenance & Hash Integrity** (from Milestone 4.5):
   - `HashService`: canonicalization, deterministic SHA-256, tamper verification
   - `inputHash` and `calculationHash` persisted in `emission_calculations`
   - `verifyHashes()` detects tampering by recomputing from stored data

### Test Results Summary

**All Test Suites Passing**:
- **Integration Tests** (test-calculation-engine.ts): 11/11 ✅
- **Precision/Determinism Tests** (test-precision.ts): 53/53 ✅
- **Pinning Tests** (test-pinning.ts): 30/30 ✅
- **Provenance/Hash Tests** (test-provenance-hash.ts): 29/29 ✅
- **Grand Total**: 123/123 tests passing ✅

### Milestone Gate Verification (4.6)

- [x] Transactional persistence with lifecycle states
- [x] Immutable SUCCESS calculations (DB trigger enforces)
- [x] DB-level idempotency (unique constraint + 2-phase check)
- [x] Concurrency safety (50 concurrent requests tested)
- [x] Recalculation creates new immutable record with lineage
- [x] Original history remains immutable
- [x] Audit events for all lifecycle transitions
- [x] Integrity verification via HashService
- [x] 123/123 tests passing
- [x] Documentation updated (PHASE_STATUS.md, CURRENT_CONTEXT.md, CHANGELOG.md)
- [x] Git commit ready

**Milestone 4.6 Status: COMPLETE AND VERIFIED**

---

## What Was Previously Completed (Phase 4 Milestone 4.5)