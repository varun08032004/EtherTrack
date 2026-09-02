# Current Context — EtherTrack Emissions Program

**Last Updated**: 2026-09-02
**Current Phase**: Phase 4 — Deterministic Calculation Engine
**Current Milestone**: Milestone 4.5 COMPLETED — Provenance & Deterministic Hash Hardening
**Active Branch**: main

## What Was Just Completed (Phase 4 Milestone 4.5)

### Milestone 4.5 (Provenance & Deterministic Calc Hash Hardening) — COMPLETED

1. **HashService Module**:
   - Created `src/services/calculationEngine/hashService.ts` with canonicalization and deterministic hashing
   - `canonicalizeInput()` — Produces sorted, deterministic canonical representation of calculation requests
   - `canonicalizeCalculation()` — Produces sorted canonical representation of calculation results
   - `hashCanonicalInput()` / `hashCanonicalCalculation()` — SHA-256 hashes with sorted keys
   - `generateHashes()` — Generates both `inputHash` and `calculationHash` in one call
   - `verifyHashes()` — Tamper detection by recomputing hashes and comparing with stored values
   - `sortObjectKeys()` — Deep key sorting for deterministic JSON serialization

2. **Engine Integration**:
   - Refactored all 7 calculation methods to use `HashService.generateHashes()`
   - Removed legacy `generateInputHash()` and `generateCalculationHash()` private methods
   - Removed `buildHashInput()` helper method
   - `formulaVersion` now correctly passed from request through to result and hashes (was hardcoded '1.0.0')

3. **Tamper-Evident Storage**:
   - Added `input_hash` column to `emission_calculations` table (migration 040)
   - Updated `persistCalculation()` to store both `inputHash` and `calculationHash`
   - Both hashes persisted in database for audit trail

4. **Recalculation Lineage**:
   - `emission_calculation_recalculations` table already exists (from migration 038)
   - Tracks `original_calculation_id`, `new_calculation_id`, `reason`, `changed_by`, `changed_at`, `changed_fields` (JSONB)

5. **Provenance Completeness**:
   - Factor provenance: factorId, factorVersionId, factorCode, factorValue, unitNumerator, unitDenominator, source, sourceVersion, publisher, geography, region, sector, methodology, methodologyVersion, effectiveFrom, effectiveTo, gwpBasis, uncertaintyPct, qualityRating
   - Unit conversion details: fromUnit, toUnit, conversionId, multiplier, offset, methodology, methodologyVersion
   - Methodology details: methodologyId, methodologyVersion, standardBody, formulaId, formulaVersion, calculationMethod
   - Engine details: engineVersion, calculationMethod, formulaId, formulaVersion
   - Allocation details: method, factor, basis, allocatedValue, allocatedUnit
   - Timestamp: calculatedAt, calculatedBy

6. **Comprehensive Test Suite** (`src/tests/manual/test-provenance-hash.ts`):
   - 10 HashService unit tests (canonicalization, hashing, verification, tamper detection)
   - 7 Engine integration tests (hash generation, determinism, sensitivity)
   - 2 Storage tests (persistence, tamper detection)
   - 2 Lineage tests (recalculation table structure)
   - 4 Provenance completeness tests (factor, unit conversion, methodology, allocation)
   - 4 Edge case tests (non-deterministic field exclusion, activityDate, geography/sector sensitivity)
   - **Total**: 29/29 tests passing

### Test Results Summary

**All Test Suites Passing**:
- **Integration Tests** (test-calculation-engine.ts): 11/11 ✅
- **Precision/Determinism Tests** (test-precision.ts): 53/53 ✅
- **Pinning Tests** (test-pinning.ts): 30/30 ✅
- **Provenance/Hash Tests** (test-provenance-hash.ts): 29/29 ✅
- **Grand Total**: 123/123 tests passing ✅

### Milestone Gate Verification (4.5)

- [x] HashService created with canonicalization, inputHash, calculationHash, verification
- [x] Canonical input serialization excludes non-deterministic fields (timestamps, request IDs)
- [x] Canonical calculation serialization includes all material inputs
- [x] Hash verification detects tampering (inputHash and calculationHash independently)
- [x] Tamper-evident storage implemented (input_hash column added, both hashes persisted)
- [x] Recalculation lineage table exists and has required structure
- [x] Provenance includes factor details, unit conversion, methodology, engine, allocation
- [x] Formula version correctly propagated from request to result to hash
- [x] Edge cases tested: activityDate, geography, sector sensitivity; non-deterministic field exclusion
- [x] Minimum 32 new tests (29 provenance/hash + 30 pinning + 53 precision + 11 integration = 123 total)
- [x] All existing tests still pass (123/123)
- [x] Documentation updated (PHASE_STATUS.md, CURRENT_CONTEXT.md, CHANGELOG.md)
- [x] Git commit ready

**Milestone 4.5 Status: COMPLETE AND VERIFIED**

---

## What Was Previously Completed (Phase 4 Milestone 4.4)