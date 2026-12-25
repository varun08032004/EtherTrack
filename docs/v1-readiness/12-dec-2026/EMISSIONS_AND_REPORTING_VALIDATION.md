# EMISSIONS AND REPORTING VALIDATION — 12 December 2026

## Executive Summary

**Status**: **PARTIALLY VALIDATED** — Core emissions endpoints exist but **NOT FULLY TESTED** due to Portfolio test failures (BLOCKER-002, BLOCKER-003). Emissions intelligence features (AI parsing, ERP sync) **NOT VALIDATED**.

---

## Scope 1, 2, 3 Calculations

### Database Schema

| Table | Scope 1 | Scope 2 | Scope 3 | Status |
|-------|---------|---------|---------|--------|
| `emission_activities` | ✅ `co2_tonnes`, `ch4_tonnes`, `n2o_tonnes` | ✅ `co2_tonnes` (location/market) | ✅ `ghg_breakdown` JSONB | ✅ Exists |
| `emission_factors` | ✅ IPCC 2006 | ✅ Grid factors | ✅ Custom factors | ✅ Exists |
| `emission_calculations` | ✅ Links activities→factors | ✅ Methodology versioning | ✅ Provenance | ✅ Exists |

### Calculation Engine

**File**: `src/services/emissions/calculationEngine.ts` (TypeScript — **NOT TESTED**)

| Feature | Implementation | Test Status |
|---------|----------------|-------------|
| Scope 1 stationary combustion | IPCC 2006 Tier 1/2 | ❌ UNTESTED |
| Scope 1 mobile combustion | IPCC 2006 | ❌ UNTESTED |
| Scope 1 fugitive emissions | IPCC 2006 | ❌ UNTESTED |
| Scope 2 location-based | Grid average factors | ❌ UNTESTED |
| Scope 2 market-based | Supplier-specific factors | ❌ UNTESTED |
| Scope 3 categories (1-15) | GHG Protocol | ❌ UNTESTED |
| Biogenic CO2 tracking | Separate field `biogenic_co2_tonnes` | ❌ UNTESTED |
| Avoided emissions | Separate field `avoided_emissions_tonnes` | ❌ UNTESTED |

---

## Manual Emissions Entry

### API Endpoint

| Endpoint | Method | Status | Test |
|----------|--------|--------|------|
| `/api/emissions/activities` | POST | ✅ Exists | ❌ E13 fails (500) |
| `/api/emissions/activities` | GET | ✅ Exists | ❌ E13 fails (500) |
| `/api/emissions/activities/:id` | PUT/DELETE | ✅ Exists | ❌ UNTESTED |

### Data Model

```typescript
// emission_activities table
{
  user_id: UUID,
  facility_id: UUID,
  activity_name: VARCHAR(300),
  activity_category: VARCHAR(100),
  activity_type: VARCHAR(100),
  period_start: DATE,
  period_end: DATE,
  quantity: NUMERIC(20,6),
  unit: VARCHAR(50),
  factor_version_id: UUID,
  co2_tonnes: NUMERIC(15,6),
  ch4_tonnes: NUMERIC(15,6),
  n2o_tonnes: NUMERIC(15,6),
  co2e_tonnes: NUMERIC(15,6),  // Calculated: CO2 + CH4*28 + N2O*265
  ghg_breakdown: JSONB,        // { gas: tonnes, gwp, co2e }
  quality_tier: ENUM,          // MEASURED, ESTIMATED, DERIVED, ASSUMED
  uncertainty_pct: NUMERIC(5,2)
}
```

---

## CSV/Excel Ingestion

### Implementation

| File | Status | Test |
|------|--------|------|
| `src/services/emissions/ingestion.ts` | TypeScript — EXISTS | ❌ UNTESTED |
| `src/services/emissions/fileParser.ts` | TypeScript — EXISTS | ❌ UNTESTED |

### Supported Formats

| Format | Parser | Status |
|--------|--------|--------|
| CSV | `csv-parse` | ✅ Exists |
| Excel (xlsx) | `xlsx` | ✅ Exists |
| Template download | ✅ API | ❌ UNTESTED |

### Validation Rules (Not Tested)

| Rule | Implementation |
|------|----------------|
| Required columns | `activity_name`, `period_start`, `period_end`, `quantity`, `unit` |
| Date format | ISO 8601 (YYYY-MM-DD) |
| Numeric validation | Quantity > 0 |
| Unit conversion | Auto-convert to base units |
| Facility linkage | Auto-create or match by name |

---

## AI-Assisted Parsing

### Implementation

| File | Status | Test |
|------|--------|------|
| `src/services/ai/emissionParser.ts` | TypeScript — EXISTS | ❌ UNTESTED |
| `src/services/ml/training/train.ts` | TypeScript — EXISTS | ❌ UNTESTED |

### Capabilities (Claimed, Not Validated)

| Feature | Description | Validation |
|---------|-------------|------------|
| Column mapping | Auto-detect column semantics | ❌ UNTESTED |
| Unit normalization | Convert "kWh", "MWh", "liters", "kg" | ❌ UNTESTED |
| Activity categorization | Map to Scope 1/2/3 categories | ❌ UNTESTED |
| Anomaly detection | Flag outliers in quantity/unit | ❌ UNTESTED |
| Confidence scoring | ML confidence per row | ❌ UNTESTED |

### Training Data

| Dataset | Size | Status |
|---------|------|--------|
| Indian emission factors | ~500 rows | ✅ Exists |
| DEFRA factors | ~1,200 rows | ✅ Exists |
| Custom templates | Variable | ❌ UNTESTED |

---

## ERP Integration

### Supported ERPs (Claimed)

| ERP | Connector | Status | Test |
|-----|-----------|--------|------|
| SAP | `src/services/erp/sap.ts` | TypeScript — EXISTS | ❌ UNTESTED |
| Tally | `src/services/erp/tally.ts` | TypeScript — EXISTS | ❌ UNTESTED |
| Zoho Books | `src/services/erp/zoho.ts` | TypeScript — EXISTS | ❌ UNTESTED |
| Custom REST | `src/services/erp/custom.ts` | TypeScript — EXISTS | ❌ UNTESTED |

### Sync Endpoints (Exist, Not Tested)

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/erp/sync` | POST | Trigger sync |
| `/api/erp/mapping` | GET/POST | Field mapping config |
| `/api/erp/status` | GET | Sync status/history |
| `/api/erp/webhook` | POST | ERP push notifications |

---

## Emission Factor Application

### Factor Database

| Source | Version | Rows | Status |
|--------|---------|------|--------|
| IPCC 2006 | 2006 | ~500 | ✅ Loaded |
| DEFRA 2023 | 2023 | ~1,200 | ✅ Loaded |
| India CEA | 2023 | ~300 | ✅ Loaded |
| Custom | User-defined | Variable | ✅ Supported |

### Factor Resolution (Not Tested)

| Rule | Logic |
|------|-------|
| Geography match | Country → State → Default |
| Temporal match | Activity period → Factor validity period |
| Activity match | Category → Type → Specific factor |
| Unit conversion | Auto-convert activity unit to factor unit |

---

## Calculation Provenance & Audit History

### Schema

| Table | Purpose | Status |
|-------|---------|--------|
| `emission_calculations` | Links activity→factor→result | ✅ Exists |
| `calculation_audit_log` | Immutable audit trail | ✅ Exists |
| `factor_versioning` | Factor immutability | ✅ Exists |

### Audit Fields (Not Tested)

| Field | Purpose |
|-------|---------|
| `calculation_id` | Unique calculation instance |
| `input_hash` | SHA-256 of inputs for immutability |
| `factor_version_id` | Exact factor used |
| `methodology_version_id` | Calculation methodology |
| `computed_by` | User/system that ran calculation |
| `computed_at` | Timestamp |
| `reviewed_by` | Verifier (maker-checker) |
| `reviewed_at` | Verification timestamp |

---

## BRSR & Report Generation

### Supported Reports

| Report | Endpoint | Status | Test |
|--------|----------|--------|------|
| BRSR Section A | `/api/reports/brsr` | ✅ Exists | ❌ UNTESTED |
| GHG Protocol | `/api/reports/ghg-protocol` | ✅ Exists | ❌ UNTESTED |
| CDP | `/api/reports/cdp` | ✅ Exists | ❌ UNTESTED |
| TCFD | `/api/reports/tcfd` | ✅ Exists | ❌ UNTESTED |
| GRI | `/api/reports/gri` | ✅ Exists | ❌ UNTESTED |

### BRSR Data Assembly (routes/brsr.js)

```javascript
// Assembles from:
// - emission_activities (Scope 1/2/3)
// - retirements (offsets)
// - energy_consumption (if tracked)
// - water/waste (if tracked)
```

**Status**: Code exists, **NO TESTS EXECUTE**

---

## Known Working Endpoint (Partial)

### Emissions Summary

**Endpoint**: `GET /api/portfolio/emissions-summary?year=2026`  
**File**: `routes/portfolio.js:1071-1093`  
**Status**: **CODE FIXED** (was using `date` column, now uses `period_start`; was using `co2e`, now uses `co2e_tonnes`)  
**Test**: E13 — **FAILS** (HTTP 500 due to CacheStrategy Redis dependency — BLOCKER-003)

```sql
-- Fixed query in routes/portfolio.js:1077-1087
SELECT
  COALESCE(SUM(co2e_tonnes), 0) AS total,
  0 AS scope1,  -- Not yet implemented
  0 AS scope2,  -- Not yet implemented
  0 AS scope3,  -- Not yet implemented
  COUNT(*) AS record_count
FROM emission_activities
WHERE user_id = $1
  AND EXTRACT(YEAR FROM period_start::date) = $2
```

---

## Validation Summary

| Capability | Implementation | Test Status | Blocker |
|------------|----------------|-------------|---------|
| Scope 1 calc | ✅ Code exists | ❌ UNTESTED | TypeScript blocker |
| Scope 2 calc | ✅ Code exists | ❌ UNTESTED | TypeScript blocker |
| Scope 3 calc | ✅ Code exists | ❌ UNTESTED | TypeScript blocker |
| Manual entry | ✅ API exists | ❌ FAIL (500) | BLOCKER-003 |
| CSV/Excel ingest | ✅ Code exists | ❌ UNTESTED | TypeScript blocker |
| AI parsing | ✅ Code exists | ❌ UNTESTED | TypeScript blocker |
| ERP sync | ✅ Code exists | ❌ UNTESTED | TypeScript blocker |
| Factor application | ✅ Code exists | ❌ UNTESTED | TypeScript blocker |
| Provenance/audit | ✅ Schema exists | ❌ UNTESTED | TypeScript blocker |
| BRSR report | ✅ Code exists | ❌ UNTESTED | TypeScript blocker |
| GHG/CDP/TCFD/GRI | ✅ Code exists | ❌ UNTESTED | TypeScript blocker |
| Emissions summary | ✅ FIXED query | ❌ FAIL (500) | BLOCKER-003 |

---

## Independent Verification (Not Done)

| Verification | Required | Status |
|--------------|----------|--------|
| Known input → Expected output | Yes | ❌ NOT DONE |
| Factor version immutability | Yes | ❌ NOT DONE |
| Unit conversion accuracy | Yes | ❌ NOT DONE |
| GWP values (CH4=28, N2O=265) | Yes | ❌ NOT DONE |
| Biogenic CO2 separation | Yes | ❌ NOT DONE |
| Avoided emissions tracking | Yes | ❌ NOT DONE |
| Maker-checker workflow | Yes | ❌ NOT DONE |
| Locked record immutability | Yes | ❌ NOT DONE |

---

## Conclusion

**EMISSIONS & REPORTING**: **NOT VALIDATED**

- ✅ Database schema exists and is complete
- ✅ API endpoints exist
- ✅ Calculation engine code exists (TypeScript)
- ❌ **NO AUTOMATED TESTS EXECUTE** due to:
  - TypeScript test blocker (BLOCKER-001) for ingestion, AI, ERP, calculations
  - Portfolio test failures (BLOCKER-002, BLOCKER-003) for emissions summary
- ❌ **NO INDEPENDENT NUMERICAL VERIFICATION** performed

**Recommendation**: For Jan 1 demo, **show UI only** with mock data. Document emissions intelligence as "implemented but requires integration testing for Pilot Ready."

---

**Report Generated**: 12 December 2026  
**Next Validation**: Post-TypeScript blocker resolution