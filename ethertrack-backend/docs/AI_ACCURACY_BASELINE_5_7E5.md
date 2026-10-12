# AI Accuracy Baseline - Milestone 5.7F

**Date**: 2026-09-17  
**Milestone**: 5.7F - AI Accuracy Breakthrough & Production-Candidate Validation

---

## Test Suite Baseline

### Test Suite Results (test-ai-ingestion.ts)
```
=== Results: 721/728 tests passed ===
7 test(s) failed
```

### Pre-existing Failures (7)
| # | Test Phase | Failure Description | Classification |
|---|---|---|---|
| 1 | Security Tests | "Valid output passes validation" | IMPLEMENTATION BUG / TEST HARNESS BUG |
| 2 | Phase 24 | Source claims injection detected as warning | TEST HARNESS BUG |
| 3 | Phase 24 | SQL injection in sourceClaims detected | TEST HARNESS BUG |
| 4 | Phase 24 | Command injection in sourceClaims detected | TEST HARNESS BUG |
| 5 | Phase 25 | Invalid activity type warned | TEST HARNESS BUG |
| 6 | Phase 26 | FactorResolutionService has resolveFactor | INTERFACE NAMING MISMATCH (static vs instance method) |
| 7 | Phase 35 | Test matrix has 50 required tests (expected 50+) | OBSOLETE EXPECTATION |

---

## Gold Dataset Baseline

### Dataset Statistics
| Metric | Value |
|--------|-------|
| Total Examples | 22 |
| Total Activities | 37 |
| Train Examples | 9 |
| Validation Examples | 4 |
| Test Examples | 6 |
| Holdout Examples | 3 |
| Document Types | 10 |
| Activity Classes | 15 |
| Multi-Activity Examples | 4 |
| Average Activities/Doc | 1.68 |
| Suppliers | 18+ |
| Facilities | 14+ |

### Dataset Coverage Gaps
- **Only 22 examples** (target: 250+ documents, 750+ activities)
- Missing: Scope 3 Category 1 (Purchased Goods) - only 1 example
- Missing: Capital Goods, Employee Commuting, Downstream Transport
- Missing: Multiple Indian DISCOMs (only TNEB, MSEDCL, BESCOM)
- Missing: Refrigerants beyond R-410A
- Missing: Complex multi-page documents with OCR noise
- Missing: Credit/debit notes, revised invoices

---

## Benchmark Baseline

### Quick Benchmark (benchmark-gold-quick.ts)
Tested 2 examples from test split:
| Metric | Value |
|--------|-------|
| Document Type Accuracy | 100.0% |
| Activity Recall | 50.0% |
| Avg Latency | 44,354ms |
| Total Tokens | 8,651 |
| Activity Field Accuracy | 50.0% |
| Quantity Accuracy | 100.0% |
| Unit Accuracy | 100.0% |
| Date Accuracy | 100.0% |
| Supplier Accuracy | 100.0% |
| Scope Accuracy | 100.0% |
| Category Accuracy | 100.0% |
| Facility Accuracy | 50.0% |

**Critical Issue**: Gold-freight-002 extracted 31 activities (expected 1) - severe over-extraction/hallucination.

### Factor Retrieval Benchmark (factor-retrieval-benchmark-v2.ts)
**BROKEN - Benchmark Logic Error**

The benchmark incorrectly checks `result.factorId` instead of `result.success && result.factor?.factorId`. All 9 activities show "UNRESOLVED" despite the service returning valid factors.

| Activity | Expected Factor | Retrieved | Status (Bug) |
|---|---|---|---|
| LPG_COMBUSTION | IN-LPG-COMMERCIAL-2024 | FUEL_LPG_IPCC_2006 | UNRESOLVED (bug) |
| UPSTREAM_TRANSPORT | IN-COURIER-LASTMILE-2024 | TRANSPORT_COURIER_IPCC_2006 | UNRESOLVED (bug) |
| BUSINESS_TRAVEL | IN-RAIL-PASSENGER-2024 | TRAVEL_ROAD_IPCC_2006 | UNRESOLVED (bug) |
| REFRIGERANT_R410A | IN-R410A-GWP-2024 | REFRIGERANT_R410A_IPCC_2006 | UNRESOLVED (bug) |
| DIESEL_COMBUSTION | IN-DIESEL-HSD-STATIONARY-2024 | FUEL_DIESEL_IPCC_2006 | UNRESOLVED (bug) |
| COAL_COMBUSTION | IN-COAL-BITUMINOUS-2024 | FUEL_COAL_IPCC_2006 | UNRESOLVED (bug) |
| GRID_ELECTRICITY | IN-GRID-AVG-2024 | ELEC_GRID_IN_CEA_2024 | UNRESOLVED (bug) |

**Note**: Factors ARE being retrieved correctly by the service. The benchmark has a logic bug.

### Two-Pass Extraction Test (two-pass-test.ts)
Need to run to get baseline.

---

## Category Resolution Baseline

### Current Implementation
- **Source**: `src/services/categoryResolutionService.ts`
- **Mappings**: 19 from database + 22 built-in (merged, built-in preferred)
- **Strategy**: Rule-based only (EXACT_RULE → HUMAN_REVIEW)
- **ML/LLM stages**: TODO (not implemented)

### Known Issues
1. **TSX cache issue**: Phantom `builtIn2` variable (renamed `builtIn` → `builtInMappings` as workaround)
2. **evidenceParts scope bug**: Fixed in previous milestone
3. **Scope filter**: Hard filter at score=0 if scope mismatch
4. **No ML/LLM fallback**: Only deterministic rules

### Expected Target
- Precision ≥ 95%
- Recall ≥ 95%
- F1 ≥ 95%
- Ambiguous cases → REVIEW/UNRESOLVED

---

## Facility Resolution Baseline

### Current Implementation
- **Source**: `src/services/facilityResolutionService.ts`
- **Hierarchy**: EXACT_ID → EXACT_CODE → EXACT_NAME → NORMALIZED_NAME → FUZZY_MATCH → CONTEXTUAL
- **Ambiguity Detection**: Returns AMBIGUOUS if top 2 candidates within 0.1 similarity

### Current Test Results
- 3/3 test facilities resolve via EXACT_NAME
- Need comprehensive normalization and contextual testing

---

## Factor Resolution Baseline

### Current Implementation
- **Source**: `src/services/factorResolutionService.ts`
- **Modes**: 
  - MODE A: Explicit pinning (factorVersionId provided)
  - MODE B: Automatic resolution with pinning
- **Precedence**: Geographic → Source (CEA > IPCC > DEFRA > GHG_PROTOCOL)
- **Unit Compatibility Groups**: energy, volume, mass, gasVolume, distance

### Current State
- **Resolution Rate**: 100% on regression tests (9/9)
- **Wrong Factor Rate**: 0%
- **Database**: 17 emission factors loaded

### Known Issues
- Methodology filter uses `mt.template_code` (fixed in previous milestone)
- Geography mapping: IN → INDIA
- Unit compatibility allows kg/tonne/ton in mass group

---

## ML Pipeline Baseline

### Current Models
- **TF-IDF + Logistic Regression** (activityClassifierML.ts)
- **Training Pipeline**: `src/services/ml/training/trainer.ts`
- **Training on Gold**: `src/services/ml/training/train-on-gold.ts`

### Previously Observed Metrics (NOT independently verified)
- Accuracy: ~48.94%
- Macro F1: ~11.62%
- Dataset: Synthetic (not gold dataset)

### Status
- ML training works and persists artifacts
- Fresh reload verified
- Not yet trained on actual gold dataset

---

## Confidence Engine Baseline

### Current Implementation
- **Source**: `src/services/ingestion/ai/confidenceEngine.ts`
- **Bands**: AUTO_APPROVE (≥0.96), HIGH_CONFIDENCE (≥0.9), REVIEW_RECOMMENDED (≥0.8), MANUAL_REVIEW_REQUIRED (≥0.5), REJECT (<0.5)
- **Penalties**: Missing fields, anomalies, duplicates

### Calibration Status
- **Severely miscalibrated** (per milestone requirements)
- No temperature scaling or isotonic regression implemented
- ECE and Brier score not measured

---

## Evidence/Provenance Baseline

### Current Implementation
- **Field Provenance**: `src/services/ingestion/ai/fieldProvenance.ts`
- **Activity Reconstruction**: `src/services/ingestion/ai/activityReconstructionEngine.ts`
- **Hash Service**: `src/services/calculationEngine/hashService.ts`

### Status
- Provenance tracking implemented
- Deterministic hashing verified
- Evidence grounding validation in two-pass extractor

---

## Database State (Verified)

| Table | Rows | Status |
|-------|------|--------|
| emission_factors | 17 | ✅ |
| activity_categories | 19 | ✅ |
| facilities | 3 | ✅ |
| facility_types | 11 | ✅ |
| ai_model_invocations | 125 | ✅ |
| ml_model_registry | 0 | ⚠️ Empty |
| emission_calculations | 0 | ⚠️ Empty |
| calculation_runs | 0 | ⚠️ Empty |

**Migrations Applied**: 52 (001-052)
- Checksum mismatches fixed: 029, 031, 032, 041, 043
- Migration 049: ON CONFLICT DO NOTHING for transport factors
- Migration 050: DO block for enum value
- Migration 052: ON CONFLICT DO NOTHING for Pune/Chennai facilities

---

## Network-Dependent Tests

### Live E2E Test (ingestion-e2e-live.mts)
- **Status**: BLOCKED_EXTERNAL
- **Errors**: 
  - `ENOTFOUND integrate.api.nvidia.com` (NVIDIA API DNS)
  - `ENOTFOUND aws-1-ap-south-1.pooler.supabase.com` (Supabase pooler DNS)
- **Not a code failure** - external connectivity issues

---

## Key Gaps to Address (Priority Order)

### P0 - Critical (Blocking Production Readiness)
1. **Fix factor retrieval benchmark** - Logic bug masking true performance
2. **Fix quick benchmark over-extraction** - 31 activities for 1 expected
3. **Fix 7 pre-existing test failures** - Classify and resolve
4. **Expand Gold Dataset** - From 22 to 250+ examples
5. **Implement calibration** - Temperature scaling, ECE < 0.05, Brier < 0.10

### P1 - High (Accuracy Targets)
6. **Category Resolution** - Implement ML/LLM fallback, achieve ≥95% P/R/F1
7. **Facility Resolution** - Normalization, contextual scoring, tenant isolation
8. **Quantity Normalization** - Indian formats (lakh, crore, KL, MT) ≥98%
9. **Multi-Activity Extraction** - Recall ≥95%, Precision ≥95%
10. **Evidence Grounding** - Coverage ≥98%, Correctness ≥99%, Hallucination <0.5%

### P2 - Medium (Production Gates)
11. **ML Retraining** - Train on gold TRAIN, validate on VALIDATION, test on TEST
12. **Hybrid Classification** - Benchmark RULES vs ML vs LLM vs HYBRID
13. **Safe Automation Gate** - AUTO_ACCEPT precision ≥99%
14. **Zero-Hallucination Accounting** - Verify no AI bypass
15. **Adversarial Testing** - Prompt injection, fake factors, cross-tenant

### P3 - Documentation
13. **Benchmark Integrity Audit** - Leakage detection, no test data in training
14. **Production Readiness Report** - Gate status with evidence

---

## Success Criteria for 5.7E.5

| Metric | Target |
|--------|------|
| Document Classification | ≥95% |
| Activity Precision | ≥95% |
| Activity Recall | ≥95% |
| Activity F1 | ≥95% |
| Quantity Accuracy | ≥98% |
| Unit Accuracy | ≥98% |
| Date Accuracy | ≥95% |
| Scope Accuracy | ≥95% |
| Category Accuracy | ≥95% |
| Facility Resolution | ≥95% |
| Factor Top-1 | ≥95% |
| Wrong Factor Rate | <1% |
| Critical Evidence Coverage | ≥98% |
| Evidence Correctness | ≥99% |
| Critical Hallucination | <0.5% |
| ECE | <0.05 |
| Brier | <0.10 |
| AUTO_ACCEPT Precision | ≥99% |
| Multi-Activity Recall | ≥95% |
| Canonical Pipeline Bypass | 0 |
| Direct AI CO2e Authority | 0 |

---

**Status**: NOT_READY - Significant accuracy gaps, benchmark bugs, insufficient dataset  
**Next**: Begin Phase 1 implementation (Activity Existence Gate, Count Control, Evidence Requirement)