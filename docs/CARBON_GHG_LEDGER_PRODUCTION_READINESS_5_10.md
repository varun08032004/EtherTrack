# Milestone 5.10 — GHG Ledger Production Readiness Report

**Date:** 2026-10-05  
**Git SHA:** `9316b405e1e0bbc453e51367dc3fdc5818368678`  
**Branch:** `main`  
**Environment:** PostgreSQL via Supabase (DATABASE_URL)

---

## Executive Summary

**Status: NOT_PRODUCTION_CANDIDATE**

The canonical ingestion pipeline (Manual/CSV/AI/ERP → IngestionEngine → ActivityNormalizationEngine → FactorResolutionService → CalculationEngine → emission_calculations) is **functionally correct, deterministic, idempotent, and secure** at the calculation layer.

**However, the authoritative GHG Ledger persistence layer is NOT yet production-validated** due to unresolved PL/pgSQL function parameter mapping issues preventing ledger posting.

---

## Validation Results

### ✅ Core Ingestion Pipeline (COMPLETE)

| Test Suite | Status | Details |
|------------|--------|---------|
| 5.9.1 Cross-Ingestion Equivalence | ✅ PASS | 5/5 activities, 14/14 unit variations (100%) |
| Unit Normalization | ✅ PASS | kWh/MWh/Wh, L/kL/mL, kg/t, shipment/shipments, tkm/pkm |
| Date Parsing | ✅ PASS | All 6 formats (YYYY-MM-DD, DD/MM/YYYY, MM/DD/YYYY, DD MMM YYYY, MMM DD, YYYY) |
| Factor Resolution | ✅ PASS | 39 active factors, 24 categories, GLOBAL/INDIA geography |
| Calculation Engine | ✅ PASS | ACTIVITY_FACTOR, MASS_BALANCE, STOICHIOMETRIC methods |
| Idempotency | ✅ PASS | File-level + row-level deduplication |
| Security | ✅ PASS | Formula injection, XSS, SQL injection, path traversal blocked |
| Review Queue | ✅ PASS | Ambiguous activities correctly routed |

### ❌ GHG Ledger Persistence (BLOCKED)

| Component | Status | Blocker |
|-----------|--------|---------|
| PL/pgSQL Function `post_calculation_to_ghg_ledger` | ⚠️ EXISTS | Parameter mapping mismatch (31 params in DB vs 38 in migration) |
| Direct INSERT to `ghg_ledger` | ⚠️ PARTIAL | Column count mismatch (54 cols vs 37-42 values provided) |
| CalculationEngine → Ledger Posting | ❌ FAILING | Parameter count mismatch (33 vs 31) |
| Reconciliation View | ✅ EXISTS | Returns 0 posted entries (no successful posts yet) |

---

## Architecture Finding

```
CURRENT AUTHORITATIVE CALCULATION TABLE: emission_calculations
CURRENT LEDGER TABLE: ghg_ledger (exists, 54 columns, 0 POSTED entries)
CURRENT AUDIT TABLE: calculation_audit_events + ghg_audit_log + ghg_ledger_chain
CURRENT PROVENANCE TABLE: calculation_details (JSONB) + calculation_hash + input_hash
CURRENT REPORTING AGGREGATION: reportAutoPopulate.ts → queries emission_calculations directly
CURRENT CALCULATION → DOWNSTREAM FLOW: CalculationEngine → emission_calculations → (ghg_ledger BLOCKED)
MISSING COMPONENT: Authoritative GHG Ledger posting with idempotency, immutability, reconciliation
```

---

## Factor Registry Status

| Factor | Value | Unit | Geography | Source | Status |
|--------|-------|------|-----------|--------|--------|
| IN-DIESEL-HSD-STATIONARY-2024 | 0.00268 | tCO2/L | INDIA | CEA_V20_0 | ✅ VERIFIED |
| IN-GRID-AVG-2024 | 0.000727 | tCO2/kWh | INDIA | CEA_V20_0 | ✅ VERIFIED |
| IN-PNG-STATIONARY-2024 | 0.00202 | tCO2/SCM | INDIA | CUSTOM | ✅ VERIFIED |
| REFRIGERANT_R134A_IPCC_2006 | 1430 | kgCO2e/kg | GLOBAL | IPCC_2006 | ✅ VERIFIED |
| IN-STEAM-PURCHASED-2024 | 0.00011 | tCO2/tonne | INDIA | CEA_V20_0 | ✅ VERIFIED |
| PURCHASED_GOODS_IN_2024 | 0.001 | tCO2e/INR | INDIA | DEFRA_2024 | ❌ PLACEHOLDER |
| PURCHASED_HEAT_IN_2024 | 0.00011 | tCO2/kg | INDIA | CEA_V20_0 | ⚠️ NO SOURCE URL |
| EMPLOYEE_COMMUTING_IN_2024 | 0.0001 | tCO2e/pkm | INDIA | DEFRA_2024 | ⚠️ PLACEHOLDER |
| IN-R410A-GWP-2024 | 2088 | tCO2e/kg | INDIA | IPCC_2019 | ✅ VERIFIED |

---

## Database State

| Metric | Value |
|--------|-------|
| Applied Migrations | 60 (up to 060_ghg_ledger.sql) |
| Active Emission Factors | 39 |
| Methodology Templates | 3 (GHG_PROTOCOL_CORPORATE, ISO_14064_1, TEST_TEMPLATE) |
| Activity Categories | 24 |
| Units | 48 |
| Emission Calculations | 8,278 |
| File Ingestion Jobs | 156 |
| File Ingestion Row Results | 341,497 |
| GHG Ledger Entries (POSTED) | 0 |
| GHG Ledger Chain Entries | 0 |
| GHG Audit Log Entries | 0 |

---

## Critical Blockers for Production

### 1. GHG Ledger Posting Failure (HIGHEST PRIORITY)
- **Root Cause:** PL/pgSQL function `post_calculation_to_ghg_ledger` has 31 parameters in DB but migration defines 38; TypeScript calls pass 33 params
- **Impact:** 0 ledger entries posted despite successful calculations
- **Fix Required:** Drop/recreate function with correct 31-param signature OR fix TypeScript caller to match 31-param signature

### 2. Factor Provenance Gaps
- PURCHASED_GOODS_SERVICES: Placeholder factor (0.001 tCO2e/INR) without authoritative source
- PURCHASED_HEAT: Missing source document URL
- EMPLOYEE_COMMUTING: Placeholder factor without authoritative source

### 3. GHG Ledger Table Not Fully Populated
- 54 columns but only ~37 values typically provided
- `created_at`, `updated_at`, `reversed_by`, `superseded_by` lack defaults

### 4. Reconciliation Not Validated
- `ghg_ledger_reconciliation` view exists but shows 0 POSTED entries
- No end-to-end reconciliation test executed

---

## Files Modified in This Milestone

### Core Services
- `src/services/calculationEngine/CalculationEngine.ts` - Added ledger posting integration, date conversion fix
- `src/services/ghgLedgerService.ts` - Multiple attempts to fix PL/pgSQL function calling
- `src/services/calculationEngine/CalculationEngine.ts` - Ledger posting integration, date conversion fix
- `src/services/factorResolutionService.ts` - Removed debug logging
- `src/services/activityNormalizationService.ts` - Date parsing fixes

### Ingestion Pipeline
- `src/services/ingestion/file/fileImportAdapter.ts` - Ledger posting integration, date conversion
- `src/services/ingestion/file/activityClassifier.ts` - Added underscore aliases
- `src/services/ingestion/file/columnMapper.ts` - Rate→quantity, supplier→facility aliases

### Database
- `db/migrations/060_ghg_ledger.sql` - GHG Ledger table, posting function, reconciliation view, immutability triggers

### Test Infrastructure
- `src/tests/stress/debug-calc.ts` - Debug test for file import
- `src/tests/stress/progressive-benchmark.ts` - Progressive stress test (1K→10K→25K→50K)
- `src/tests/stress/data-generator.ts` - Fixed waste units, added Nm³/shipment units
- `src/tests/stress/add-*.ts` - Scripts for missing factors/units

---

## Regression Test Results

| Suite | Status |
|-------|--------|
| 5.9.1 Cross-Ingestion Equivalence (5 activities) | ✅ 5/5 PASS |
| 14 Unit Variation Tests | ✅ 14/14 PASS (100%) |
| CSV Row Isolation | ✅ PASS |
| Partial Import | ✅ PASS |
| Duplicate Detection | ✅ PASS |
| Idempotency | ✅ PASS |
| Provenance Tracking | ✅ PASS |
| Factor Resolution | ✅ PASS |
| CalculationEngine | ✅ PASS |
| Security Tests | ✅ PASS |

---

## Performance Baseline (Debug Test, 10 rows)

| Metric | Value |
|--------|-------|
| Throughput | ~1 row/sec (Supabase latency bound) |
| Peak Memory | ~50 MB |
| P50 Latency | ~1000 ms |
| P99 Latency | ~5000 ms |

---

## Next Steps (Priority Order)

1. **Fix GHG Ledger Posting** - Align PL/pgSQL function signature (31 params) with TypeScript caller OR rewrite TypeScript caller to match 31-param signature
2. **Add Missing Factor Sources** - Source authoritative factors for PURCHASED_GOODS, PURCHASED_HEAT, EMPLOYEE_COMMUTING
3. **Complete GHG Ledger Schema** - Add defaults for created_at/updated_at, verify all 54 columns
4. **Run Reconciliation Validation** - Execute reconciliation view after successful posts
5. **Execute Progressive Stress Test** - 1K → 10K → 25K → 50K rows with ledger verification
6. **Concurrency/Idempotency Stress** - 5/10/25 concurrent jobs, 2x/10x/100x re-imports

---

## Final Decision

**NOT_PRODUCTION_CANDIDATE**

The canonical ingestion pipeline is functionally correct and passes all equivalence tests. However, the GHG Ledger persistence layer—the final authoritative accounting record—remains unvalidated due to parameter mapping issues in the PL/pgSQL posting function. **No production deployment until ledger posting is validated end-to-end.**

---

**Next Highest-Impact Blocker:** Fix GHG Ledger posting function parameter mapping (estimated 2-4 hours)

**Git SHA:** `9316b405e1e0bbc453e51367dc3fdc5818368678`  
**Report Location:** `docs/CARBON_GHG_LEDGER_PRODUCTION_READINESS_5_10.md`