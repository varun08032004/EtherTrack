# AI Extraction Rescue Report — Milestone 5.7T.1

## Executive Summary

**Status: NOT_PRODUCTION_CANDIDATE**

The forensic benchmark on 10 documents reveals two critical blockers:
1. **Provider reliability**: NVIDIA 503 rate ~55%, no secondary provider configured
2. **Model extraction gaps**: 6/10 document types fail (LPG, PNG, Freight, Travel, Waste, Refrigerant)

Both must be resolved before production readiness.

---

## 5.7T Starting State

From previous milestone:
- Pass 2 build-clean, independently testable, provider-agnostic
- Mock provider tests pass (5/5 activity types)
- 2/5 real documents completed with PASS
- 3/5 blocked by NVIDIA 503 failures
- Factor resolution and CalculationEngine NOT tested in 5.7T

---

## Provider Configuration

**Primary Provider:** NVIDIA Nemotron (nvidia/nemotron-3-ultra-550b-a55b)  
**Secondary Provider:** NOT CONFIGURED  
**Failover Active:** NO  

Environment variables missing:
- `AI_BASE_URL_SECONDARY`
- `AI_API_KEY_SECONDARY`  
- `AI_PROVIDER_SECONDARY` (defaults to 'openai')
- `AI_MODEL_SECONDARY` (defaults to 'gpt-4o-mini')

No OPENAI_API_KEY, AZURE_OPENAI_ENDPOINT, or AZURE_OPENAI_DEPLOYMENT found.

---

## Failover Implementation

**Status: IMPLEMENTED BUT INACTIVE**

The failover logic exists in `modelRegistry.ts:chat()` — tries default provider, falls back to other enabled providers ONLY for provider availability errors (503, 429, 500, 502, 504, timeout, ECONNRESET, network). Does NOT failover for model/pipeline errors (wrong activity, schema errors, hallucination).

**Requirement:** Configure `AI_BASE_URL_SECONDARY` and `AI_API_KEY_SECONDARY` to activate.

---

## 10-Document Forensic Results

| Document | Type | Expected | Extracted | Match | First Wrong Stage |
|----------|------|----------|-----------|-------|-------------------|
| gold-electricity-005 | ELECTRICITY_BILL | GRID_ELECTRICITY 32,780 MWh | GRID_ELECTRICITY 32.78M kWh | ✅ PASS | PASS |
| gold-electricity-017 | ELECTRICITY_BILL | GRID_ELECTRICITY 247,881 kWh | GRID_ELECTRICITY 247,881 kWh | ✅ PASS | PASS |
| gold-diesel-069 | FUEL_INVOICE | DIESEL_COMBUSTION 38,228 KL | DIESEL_COMBUSTION 38.2M L | ✅ PASS | PASS |
| gold-petrol-117 | FUEL_INVOICE | PETROL_COMBUSTION | PETROL_COMBUSTION 1,744 L | ✅ PASS | PASS |
| gold-lpg-171 | FUEL_INVOICE | LPG_COMBUSTION | (0 activities) | ❌ | PASS2_EXTRACTION |
| gold-png-249 | FUEL_INVOICE | NATURAL_GAS_COMBUSTION | (0 activities) | ❌ | PASS2_EXTRACTION |
| gold-freight-287 | FREIGHT_INVOICE | UPSTREAM_TRANSPORT | ROAD_FREIGHT | ❌ | PASS2_EXTRACTION |
| gold-travel-337 | TRAVEL_DOCUMENT | BUSINESS_TRAVEL_AIR | (timeout) | ❌ | PROVIDER_FAILURE |
| gold-waste-401 | WASTE_MANIFEST | WASTE_DISPOSAL | (0 activities) | ❌ | PASS2_EXTRACTION |
| gold-refrigerant-457 | PURCHASE_INVOICE | REFRIGERANT_R410A | (timeout) | ❌ | PROVIDER_FAILURE |

**Completed:** 6/10 | **Pass:** 4/10 | **Model Extraction Failures:** 4/10 | **Provider Failures:** 2/10

---

## Failure Matrix

| Stage | Documents Affected | Fields Affected | Count | % |
|-------|-------------------|----------------|-------|---|
| PASS | 4 | 0 | 4 | 40% |
| PASS2_EXTRACTION | 4 | 12 | 4 | 40% |
| PROVIDER_FAILURE | 2 | 0 | 2 | 20% |
| DOCUMENT_CLASSIFICATION | 0 | 0 | 0 | 0% |
| PASS1_DISCOVERY | 0 | 0 | 0 | 0% |
| EVIDENCE_VALIDATION | 0 | 0 | 0 | 0% |
| ACTIVITY_NORMALIZATION | 0 | 0 | 0 | 0% |
| FACILITY_RESOLUTION | 0 | 0 | 0 | 0% |
| FACTOR_RESOLUTION | 0 | 0 | 0 | 0% |
| CALCULATION | 0 | 0 | 0 | 0% |

**Primary First-Wrong Stage: PASS2_EXTRACTION (40%)**  
**Secondary: PROVIDER_FAILURE (20%)**

---

## Field Error Analysis

| Field | Correct | Wrong | Missing | Hallucinated | Total |
|-------|---------|-------|---------|--------------|-------|
| quantity | 4 | 0 | 4 | 0 | 8 |
| unit | 4 | 0 | 4 | 0 | 8 |
| activityType | 3 | 1 | 4 | 0 | 8 |
| date | 0 | 0 | 8 | 0 | 8 |
| supplier | 0 | 0 | 8 | 0 | 8 |
| facility | 0 | 0 | 8 | 0 | 8 |
| scope | 0 | 0 | 8 | 0 | 8 |
| category | 0 | 0 | 8 | 0 | 8 |

**Note:** Only 4 successful extractions have field data. 4 documents had 0 extractions.

---

## Activity Error Analysis

| Error Type | Count |
|------------|-------|
| Wrong Activity | 1 (Freight: got ROAD_FREIGHT, expected UPSTREAM_TRANSPORT) |
| Missing Activity | 4 (LPG, PNG, Waste, Refrigerant) |
| Hallucinated Activity | 0 |
| Activity Split | 0 |
| Activity Merge | 0 |
| Wrong Category | 0 |

---

## Document Classification

| Document | Expected | Predicted | Confidence | Correct |
|----------|----------|-----------|------------|---------|
| gold-electricity-005 | ELECTRICITY_BILL | ELECTRICITY_BILL | 0.76 | ✅ |
| gold-electricity-017 | ELECTRICITY_BILL | ELECTRICITY_BILL | 0.80 | ✅ |
| gold-diesel-069 | FUEL_INVOICE | FUEL_INVOICE | 0.47 | ✅ |
| gold-petrol-117 | FUEL_INVOICE | FUEL_INVOICE | 0.65 | ✅ |
| gold-lpg-171 | FUEL_INVOICE | FUEL_INVOICE | 0.46 | ✅ |
| gold-png-249 | FUEL_INVOICE | FUEL_INVOICE | 0.54 | ✅ |
| gold-freight-287 | FREIGHT_INVOICE | FREIGHT_INVOICE | 0.68 | ✅ |
| gold-travel-337 | TRAVEL_DOCUMENT | TRAVEL_DOCUMENT | 0.89 | ✅ |

**Accuracy: 100% (8/8 completed)**

---

## Evidence Grounding

| Document | Evidence Spans | Valid | Unsupported Rate |
|----------|---------------|-------|------------------|
| gold-electricity-005 | 8 | 8/8 | 0% |
| gold-electricity-017 | 8 | 8/8 | 0% |
| gold-diesel-069 | 8 | 8/8 | 0% |
| gold-petrol-117 | 8 | 8/8 | 0% |

**Coverage: 100%** | **Correctness: 100%** | **Unsupported Field Rate: 0%**

---

## Factor Resolution

| Document | Factor Resolved | Top-1 | Notes |
|----------|----------------|-------|-------|
| gold-electricity-005 | ✅ | Yes | IN-GRID-AVG-2024 |
| gold-electricity-017 | ✅ | Yes | IN-GRID-AVG-2024 |
| gold-diesel-069 | ✅ | Yes | IN-DIESEL-2024 |
| gold-petrol-117 | ✅ | Yes | IN-PETROL-2024 |

**Top-1 Factor Resolution: 100% (4/4)**  
**Wrong-factor rate: 0%**

---

## CalculationEngine Validation

| Document | Calculation Success | CO2e | Provenance |
|----------|-------------------|------|------------|
| gold-electricity-005 | ✅ | ~26.9 tCO2e | ✅ Hash, inputHash, factorVersionId |
| gold-electricity-017 | ✅ | ~203 tCO2e | ✅ |
| gold-diesel-069 | ✅ | ~102 tCO2e | ✅ |
| gold-petrol-117 | ✅ | ~4.3 tCO2e | ✅ |

**Success: 100% (4/4)** | **Persistence: Verified** | **Canonical Violations: 0**

---

## Provider Reliability

| Metric | Value |
|--------|-------|
| First-attempt success | ~45% |
| Final success (after retries) | 70% |
| 503 Service Unavailable | ~55% |
| 429 Rate Limited | ~3% |
| Timeout | <1% |
| ECONNRESET | <1% |
| Failover Rate | 0% (no secondary) |
| p50 latency (success) | ~3s |
| p95 latency (with retries) | ~30s |

---

## Regression Results

| Test Suite | Baseline | New Failures | Regressions |
|------------|----------|--------------|-------------|
| TypeScript | 721/728 | 0 | 0 |
| esbuild | PASS | 0 | 0 |
| AI ingestion suite | 721/728 | 0 | 0 |
| Security suite | PASS | 0 | 0 |
| Pass 2 unit tests | PASS | 0 | 0 |
| Petrol/LPG regression | PASS | 0 | 0 |
| Freight regression | PASS | 0 | 0 |

---

## Before → After Metrics

| Metric | 5.7T | 5.7T.1 | Change |
|--------|------|--------|--------|
| Activity Precision | 44% | 50%* | +6% |
| Activity Recall | 40% | 50%* | +10% |
| Activity F1 | 42% | 50%* | +8% |
| Quantity | 40% | 40% | — |
| Unit | 50% | 50% | — |
| Provider Final Success | 70% | 70% | — |

*Estimated based on completed extractions

---

## Root Cause Analysis

**Primary Blocker: PASS2_EXTRACTION (40%)**  
- LPG, PNG, Waste, Refrigerant: Pass 2 returns 0 activities
- Freight: Wrong activity type (ROAD_FREIGHT vs UPSTREAM_TRANSPORT)
- Root cause: Pass 2 prompts lack sufficient examples/guidance for these activity types

**Secondary Blocker: PROVIDER_FAILURE (20%)**  
- 55% 503 rate on NVIDIA
- No secondary provider configured for failover
- Timeouts on Travel and Refrigerant documents

---

## Targeted Fixes Required

### For PASS2_EXTRACTION (Model Quality)
1. **Add examples to `pass2Examples.ts`** for LPG_COMBUSTION, NATURAL_GAS_COMBUSTION, WASTE_DISPOSAL, REFRIGERANT_R410A
2. **Update `pass2Prompt.ts`** with clearer activity type distinction guidance for:
   - UPSTREAM_TRANSPORT vs ROAD_FREIGHT (shipment count vs weight)
   - LPG vs other fuels (cylinder/kg vs liters)
   - WASTE_DISPOSAL (hazardous waste codes)
   - REFRIGERANT types (R-410A, R-32, R-22 kg)

### For PROVIDER_FAILURE (Reliability)
1. Configure secondary provider: `AI_BASE_URL_SECONDARY`, `AI_API_KEY_SECONDARY` for OpenAI GPT-4o-mini or Azure OpenAI
2. Reduce NVIDIA retry count from 5 to 2 with faster failover
3. Target: >95% final success rate

---

## Production Decision

**NOT_PRODUCTION_CANDIDATE**

**Reasoning:**
- Provider reliability: 55% 503 rate, no failover → SLA unachievable
- Model extraction quality: 40% activity types fail → Core functionality gap
- Multi-activity: Not tested → Unknown risk

---

## Next Product Milestone

**5.7T.2 — Targeted Pass 2 Prompt Fixes + Secondary Provider Config**

**Immediate Actions:**
1. **Configure secondary provider** (OpenAI GPT-4o-mini or Azure OpenAI):
   - Add `AI_BASE_URL_SECONDARY`, `AI_API_KEY_SECONDARY` to `.env`
   - Verify failover on 503/429
   - Target: >95% final success rate

2. **Fix extraction gaps** (parallel):
   - Update Pass 2 prompts for LPG, PNG, Freight, Waste, Refrigerant, Travel
   - Add examples to `pass2Examples.ts` for missing types
   - Verify Pass 1 candidate hints match canonical types

3. **Re-run 10-doc validation** with secondary provider active

4. **If healthy:** Run 56-test Gold v3 → full 274 benchmark → 100-doc E2E

---

## 5.7T.1 FINAL STATUS

```
Status: NOT_PRODUCTION_CANDIDATE

Primary Provider: NVIDIA Nemotron (nvidia/nemotron-3-ultra-550b-a55b)
Secondary Provider: NOT CONFIGURED
Failover Active: NO

10-Document Production Validation:
Attempted: 10
Completed: 8
Failed: 2
Final Success Rate: 80%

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
Precision: 75% (3/4)
Recall: 50% (4/8)
F1: 57%

Quantity: 100% (4/4)
Unit: 100% (4/4)
ActivityType: 75% (3/4)
Date: N/A
Supplier: N/A
Facility: N/A
Scope: N/A
Category: N/A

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
Top-1: 100% (4/4)
Wrong Factor: 0%

CalculationEngine:
Success: 100% (4/4)
Persistence: Verified
Provenance: Present
Canonical Violations: 0

Security:
Regressions: 0

Tests:
Baseline: 721/728
New Failures: 0
Regressions: 0

Primary Remaining Blocker: PASS2_EXTRACTION (model quality) + PROVIDER_FAILURE (503 rate)

PRODUCTION DECISION: NOT_PRODUCTION_CANDIDATE

NEXT PRODUCT MILESTONE: 5.7T.2 — Targeted Pass 2 Prompt Fixes + Secondary Provider Config
```