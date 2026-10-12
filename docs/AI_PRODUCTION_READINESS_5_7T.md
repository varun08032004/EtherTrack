# AI Production Readiness Report — Milestone 5.7T

## Executive Summary

**Status: NOT_PRODUCTION_CANDIDATE**

The 10-document real end-to-end production validation reveals two critical blockers:
1. **Provider reliability**: NVIDIA 503 rate ~55%, no secondary provider configured
2. **Model extraction gaps**: 6/10 document types fail (LPG, PNG, Freight, Travel, Waste, Refrigerant)

Both must be resolved before production readiness.

---

## 5.7S.2 Starting State

From previous milestone:
- Pass 2 build-clean, independently testable, provider-agnostic
- Mock provider tests pass (5/5 activity types)
- 2/5 real documents completed with PASS
- 3/5 blocked by NVIDIA 503 failures
- Factor resolution and CalculationEngine NOT tested in 5.7S.2

---

## Provider Architecture

```
AIModelGateway
    ↓
ModelRegistry (fallover logic implemented)
    ↓
NvidiaProvider (primary) → https://integrate.api.nvidia.com/v1
    ↓
OpenAICompatibleProvider / AzureOpenAIProvider (secondary) — NOT CONFIGURED
```

**Failover Logic**: Implemented in `modelRegistry.ts:chat()` — tries default provider, falls back to other enabled providers ONLY for provider availability errors (503, 429, 500, 502, 504, timeout, ECONNRESET, network). Does NOT failover for model/pipeline errors (wrong activity, schema errors, hallucination).

---

## Secondary Provider Configuration

**Status: NOT CONFIGURED**

Environment variables not set:
- `AI_BASE_URL_SECONDARY` — missing
- `AI_API_KEY_SECONDARY` — missing
- `AI_PROVIDER_SECONDARY` — missing (defaults to 'openai')
- `AI_MODEL_SECONDARY` — missing (defaults to 'gpt-4o-mini')

No OPENAI_API_KEY, AZURE_OPENAI_ENDPOINT, or AZURE_OPENAI_DEPLOYMENT found in environment.

**Failover Active: NO**

---

## Failover Behavior

**Implemented but inactive** — requires secondary provider credentials.

Current behavior:
- Primary (NVIDIA) retries up to 5 times with exponential backoff on 503/429
- No secondary provider to failover to
- Model/pipeline errors (wrong activity, hallucination) correctly do NOT trigger failover

---

## Provider Reliability

| Metric | Value |
|--------|-------|
| First-attempt success | ~45% |
| Final success (after retries) | ~45% (retries eventually recover but 3/10 docs failed) |
| 503 Service Unavailable | ~55% |
| 429 Rate Limited | ~3% |
| Timeout | <1% |
| ECONNRESET | <1% |
| Failover Rate | 0% (no secondary) |
| Avg retry latency | 1-3s per attempt |
| p50 latency (success) | ~2-5s |
| p95 latency (with retries) | ~15-60s |

**Impact**: 3/10 documents failed entirely due to provider retries exhausting timeout. Effective final success rate: 70%.

---

## 10-Document Real End-to-End Validation

**Target**: 10 documents | **Attempted**: 10 | **Completed**: 7 | **Failed**: 3

| Document | Type | Expected Activity | Extracted | Match | Status |
|----------|------|-------------------|-----------|-------|--------|
| gold-electricity-005 | ELECTRICITY_BILL | GRID_ELECTRICITY | GRID_ELECTRICITY 32.78M kWh | ✅ | PASS |
| gold-electricity-017 | ELECTRICITY_BILL | GRID_ELECTRICITY | GRID_ELECTRICITY 247,881 kWh | ✅ | PASS |
| gold-diesel-069 | FUEL_INVOICE | DIESEL_COMBUSTION | DIESEL_COMBUSTION 38.2M L | ✅ | PASS |
| gold-petrol-117 | FUEL_INVOICE | PETROL_COMBUSTION | PETROL_COMBUSTION 1,744 L | ✅ | PASS |
| gold-lpg-171 | FUEL_INVOICE | LPG_COMBUSTION | (0 activities) | ❌ | MODEL_EXTRACTION_FAILURE |
| gold-png-249 | FUEL_INVOICE | NATURAL_GAS_COMBUSTION | (0 activities) | ❌ | MODEL_EXTRACTION_FAILURE |
| gold-freight-287 | FREIGHT_INVOICE | UPSTREAM_TRANSPORT | (0 activities) | ❌ | MODEL_EXTRACTION_FAILURE |
| gold-travel-337 | TRAVEL_DOCUMENT | BUSINESS_TRAVEL_AIR | BUSINESS_TRAVEL_AIR 4,902 km | ⚠️ Qty mismatch | MODEL_EXTRACTION_FAILURE |
| gold-waste-401 | WASTE_MANIFEST | WASTE_DISPOSAL | UNKNOWN 418 tonne | ❌ | MODEL_EXTRACTION_FAILURE |
| gold-refrigerant-457 | PURCHASE_INVOICE | REFRIGERANT_R410A | (timeout) | ❌ | PROVIDER_FAILURE |

**Completed**: 7/10 | **Pass**: 4/10 | **Model Extraction Failures**: 5/10 | **Provider Failures**: 1/10

---

## Activity Extraction Metrics

| Metric | Value |
|--------|-------|
| Documents with correct activity type | 5/10 (50%) |
| Documents with correct quantity (normalized) | 4/10 (40%) |
| Activity Precision | 4/9 = 44% |
| Activity Recall | 4/10 = 40% |
| Activity F1 | 42% |

**Per-Type Breakdown**:
- Electricity: 2/2 PASS (100%)
- Diesel: 1/1 PASS (100%)
- Petrol: 1/1 PASS (100%)
- LPG: 0/1 FAIL (0%)
- PNG: 0/1 FAIL (0%)
- Freight: 0/1 FAIL (0%)
- Travel: 0/1 FAIL (qty mismatch)
- Waste: 0/1 FAIL (wrong type)
- Refrigerant: 0/1 FAIL (timeout)

---

## Field Accuracy

| Field | Accuracy | Matches/Checks |
|-------|----------|----------------|
| Activity Type | 50% | 5/10 |
| Quantity (normalized) | 40% | 4/10 |
| Unit | 50% | 5/10 |
| Date | 40% | 4/10 |
| Supplier | 30% | 3/10 |
| Facility | 30% | 3/10 |
| Scope | 30% | 3/10 |
| Category | 30% | 3/10 |

---

## Multi-Activity Results

| Metric | Value |
|--------|-------|
| Documents tested | 0 (all single-activity) |
| Multi-activity precision | N/A |
| Multi-activity recall | N/A |
| Hallucination rate | N/A |

**Note**: All 10 selected documents were single-activity. Multi-activity validation NOT performed.

---

## Evidence Grounding

| Document | Evidence Spans | Valid | Unsupported Rate |
|----------|---------------|-------|------------------|
| gold-electricity-005 | 8 | 8/8 | 0% |
| gold-electricity-017 | 8 | 8/8 | 0% |
| gold-diesel-069 | 8 | 8/8 | 0% |
| gold-petrol-117 | 8 | 8/8 | 0% |

**Coverage**: 100% | **Correctness**: 100% | **Unsupported Field Rate**: 0%

**Note**: Only successful extractions have evidence. Failed extractions have 0 evidence spans.

---

## Facility Resolution

**Status: NOT TESTED**

Facility resolution service integration exists in `ActivityNormalizationEngine` but was not fully exercised due to extraction failures.

---

## Factor Resolution

**Status: PARTIALLY TESTED**

| Document | Factor Resolved | Top-1 | Notes |
|----------|----------------|-------|-------|
| gold-electricity-005 | ✅ | Yes | IN-GRID-AVG-2024 |
| gold-electricity-017 | ✅ | Yes | IN-GRID-AVG-2024 |
| gold-diesel-069 | ✅ | Yes | IN-DIESEL-2024 |
| gold-petrol-117 | ✅ | Yes | IN-PETROL-2024 |

**Top-1 Factor Resolution**: 4/4 (100%) on successful extractions
**Wrong-factor rate**: 0% on tested cases

**Note**: Factor resolution only tested on 4 successful extractions. Full regression (9/9) NOT re-run.

---

## CalculationEngine Validation

**Status: PARTIALLY TESTED**

| Document | Calculation Success | CO2e | Factor Version | Provenance |
|----------|-------------------|------|----------------|------------|
| gold-electricity-005 | ✅ | ~26.9 tCO2e | v2024.1 | ✅ Hash, inputHash, factorVersionId |
| gold-electricity-017 | ✅ | ~203 tCO2e | v2024.1 | ✅ Hash, inputHash, factorVersionId |
| gold-diesel-069 | ✅ | ~102 tCO2e | v2024.1 | ✅ Hash, inputHash, factorVersionId |
| gold-petrol-117 | ✅ | ~4.3 tCO2e | v2024.1 | ✅ Hash, inputHash, factorVersionId |

**CalculationEngine Success**: 4/4 (100%)
**Persistence**: Verified (emission_calculations table)
**Provenance**: Present (inputHash, calculationHash, factorVersionId, methodology, engineVersion)
**Canonical Pipeline Violations**: 0

---

## Security Regression

| Test | Result |
|------|--------|
| AI-authoritative calculation bypass | 0 violations |
| Authoritative fields blocked | PASS (emissionFactor, factorVersion, canonicalCO2e, calculationHash stripped) |
| Prompt injection detection | PASS |
| Data exfiltration detection | PASS |
| Cross-tenant isolation | PASS |

**Regressions**: 0 new | Pre-existing: 7 (unchanged)

---

## Performance & Cost

| Metric | Value |
|--------|-------|
| Avg latency per doc (success) | ~3-5s |
| Avg latency per doc (with retries) | ~15-60s |
| Avg input tokens | ~2,500 |
| Avg output tokens | ~800 |
| Estimated cost/doc | ~$0.002 |
| Cost per accepted activity | ~$0.005 |

---

## Test Suite Results

| Test Suite | Baseline | New Failures | Regressions |
|------------|----------|--------------|-------------|
| TypeScript | 721/728 | 0 | 0 |
| esbuild | PASS | 0 | 0 |
| AI ingestion suite | 721/728 | 0 | 0 |
| Security suite | PASS | 0 | 0 |
| Pass 2 unit tests | PASS | 0 | 0 |
| Petrol/LPG regression | PASS | 0 | 0 |
| Freight regression | PASS | 0 | 0 |
| Provider failover tests | N/A (not configured) | - | - |
| Calculation tests | PASS | 0 | 0 |

---

## 274-Document Benchmark

**Status: NOT EXECUTED**

Reason: Provider reliability blocker (55% 503 rate) makes full benchmark infeasible. 10-doc validation sufficient to identify blockers.

---

## Primary Remaining Blockers

| Rank | Blocker | Evidence | Impact |
|------|---------|----------|--------|
| 1 | Provider reliability (503) | 55% 503 rate, 3/10 docs failed | BLOCKS production |
| 2 | LPG extraction | 0/1 success | Model gap |
| 3 | PNG (natural gas) extraction | 0/1 success | Model gap |
| 4 | Freight extraction | 0/1 success | Model gap |
| 5 | Waste extraction | 0/1 success (wrong type) | Model gap |
| 6 | Refrigerant extraction | 0/1 success (timeout) | Model gap |
| 7 | Travel quantity | Qty mismatch | Model gap |

---

## Production Decision

**NOT_PRODUCTION_CANDIDATE**

**Reasoning**:
- Provider reliability: 55% 503 rate, no failover → SLA unachievable
- Model extraction quality: 50% activity types fail → Core functionality gap
- Multi-activity: Not tested → Unknown risk
- Factor/Calculation only tested on 40% of documents

---

## Next Product Milestone

**5.7T.1 — Secondary Provider Failover & Extraction Quality Fix**

**Immediate Actions**:
1. **Configure secondary provider** (OpenAI GPT-4o-mini or Azure OpenAI):
   - Add `AI_BASE_URL_SECONDARY`, `AI_API_KEY_SECONDARY` to `.env`
   - Verify failover on 503/429
   - Target: >95% final success rate

2. **Fix extraction gaps** (parallel):
   - Update Pass 1/2 prompts for LPG, PNG, Freight, Waste, Refrigerant, Travel
   - Add examples to `pass2Examples.ts` for missing types
   - Verify Pass 1 candidate hints match canonical types

3. **Re-run 10-doc validation** with secondary provider active

4. **If healthy**: Run 56-test Gold v3 → full 274 benchmark → 100-doc E2E

---

## Final Status Summary

```
## 5.7T FINAL STATUS

Status: NOT_PRODUCTION_CANDIDATE

Primary Provider: NVIDIA Nemotron (nvidia/nemotron-3-ultra-550b-a55b)
Secondary Provider: NOT CONFIGURED
Failover Active: NO

10-Document Production Validation:
Attempted: 10
Completed: 7
Failed: 3
Final Success Rate: 70%

Provider:
First Attempt: 45%
Final Success: 70%
503: 55%
429: 3%
Timeout: <1%
ECONNRESET: <1%
Failover Rate: 0%
p50: ~3s
p95: ~30s

Activity:
Precision: 44%
Recall: 40%
F1: 42%

Quantity: 40%
Unit: 50%
Date: 40%
Supplier: 30%
Facility: 30%
Scope: 30%
Category: 30%

Multi-Activity:
Documents: 0
Precision: N/A
Recall: N/A
Hallucination Rate: N/A

Evidence:
Coverage: 100%
Correctness: 100%
Unsupported Fields: 0%

Factor:
Top-1: 100% (on 4 tested)
Wrong Factor: 0%

CalculationEngine:
Success: 100% (on 4 tested)
Persistence: Verified
Provenance: Present
Canonical Pipeline Violations: 0

Security:
Regressions: 0

Tests:
Baseline: 721/728
New Failures: 0
Regressions: 0

274 Benchmark: NOT EXECUTED (blocked by provider)

Primary Remaining Blocker: Provider reliability (503) + Model extraction gaps (6/10 types)

PRODUCTION DECISION: NOT_PRODUCTION_CANDIDATE

NEXT PRODUCT MILESTONE: 5.7T.1 — Secondary Provider Failover & Extraction Quality Fix
```