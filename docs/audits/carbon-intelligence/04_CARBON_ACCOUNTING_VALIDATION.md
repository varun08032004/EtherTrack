# Carbon Accounting Validation Report

**Audit Date:** 1 December 2026  
**Product:** EtherTrack Carbon Intelligence  
**Phase:** 4 — Carbon Accounting Validation (Scope 1, 2, 3, Factors, Calculations, GWP, Units, Methodology)

---

## 1. Methodology Compliance

### 1.1 Supported Methodologies

| Methodology | Code | Version | Standard Body | Scopes Covered | Status |
|-------------|------|---------|---------------|----------------|--------|
| GHG Protocol Corporate Standard | `GHG_PROTOCOL_CORPORATE` | 2015 | GHG Protocol | 1, 2, 3 | ✅ Implemented |
| ISO 14064-1:2018 | `ISO_14064_1` | 2018 | ISO | 1, 2, 3 | ✅ Schema only |
| SEBI BRSR Core | `BRSR_CORE` | 2024 | SEBI | 1, 2 | ✅ Implemented |
| PAT (Perform, Achieve, Trade) | `PAT` | 2024 | BEE | 1, 2 | ✅ Schema only |
| CCTS (Carbon Credit Trading Scheme) | `CCTS` | 2024 | BEE | 1, 2 | ✅ Schema only |

**Source:** `emissionFactorLibrary.ts:767-924` — `seedMethodologyTemplates()`

### 1.2 GHG Protocol Conformance

| Requirement | Implementation | Status |
|-------------|----------------|--------|
| Scope 1: Direct emissions | Stationary combustion, Mobile combustion, Fugitive, Process | ✅ |
| Scope 2: Indirect energy | Location-based + Market-based (dual reporting) | ✅ |
| Scope 3: Value chain | All 15 categories with factors | ✅ Factors only |
| Organisational boundaries | Equity share, Financial control, Operational control | ✅ Schema |
| Operational boundaries | Categorization by scope + category | ✅ |
| Base year | `organizations.base_year` + recalculation policy | ✅ Schema |
| Recalculation triggers | Policy JSONB, ledger SUPERSEDED | ✅ Partial |
| Inventory quality | `qualityTier` (MEASURED/ESTIMATED/DERIVED/ASSUMED) | ✅ |

---

## 2. Scope 1 Validation

### 2.1 Categories Implemented

| Category | Activity Types | Factors Available | Unit | Source |
|----------|----------------|-------------------|------|--------|
| Stationary Combustion | Diesel, Petrol, Natural Gas, Coal, LPG, Furnace Oil, Biomass | 7 | L, kg, m3, SCM | IPCC 2006, CEA 2024, DEFRA 2024 |
| Mobile Combustion | Company Vehicle Diesel/Petrol/CNG | 3 | km | DEFRA 2024 |
| Fugitive Emissions | R-410A, R-22, R-32, R-134a, SF6, Methane | 6 | kg | IPCC AR6 GWP100 |
| Process Emissions | Cement, Iron & Steel, Aluminium, Fertilizer (PAT) | 4 | tonne | BEE PAT |

### 2.2 Factor Accuracy Check (India Context)

| Fuel | Code | Factor (tCO2/unit) | Unit | Source | Reference Match |
|------|------|-------------------|------|--------|-----------------|
| Diesel (HSD) Stationary | `IN-DIESEL-HSD-STATIONARY-2024` | 0.00268 | L | CEA V20.0 | ✅ IPCC 2006: 2.68 kg/L |
| Diesel Mobile | `IN-DIESEL-HSD-MOBILE-2024` | 0.00258 | L | CEA V20.0 | ✅ |
| Petrol Mobile | `IN-PETROL-MOBILE-2024` | 0.00231 | L | CEA V20.0 | ✅ IPCC 2006: 2.31 kg/L |
| PNG Stationary | `IN-PNG-STATIONARY-2024` | 0.00202 | SCM | Custom | ⚠️ Not standard |
| CNG Transport | `IN-CNG-TRANSPORT-2024` | 0.00202 | kg | Custom | ⚠️ |
| LPG Commercial | `IN-LPG-COMMERCIAL-2024` | 0.00298 | kg | CEA V20.0 | ✅ IPCC 2006: 2.98 kg/kg |
| Bituminous Coal | `IN-COAL-BITUMINOUS-2024` | 0.00242 | kg | CEA V20.0 | ✅ IPCC 2006: 2.42 kg/kg |

**Global Factors (fallback):**
| Fuel | Code | Factor | Unit | Source |
|------|------|--------|------|--------|
| Diesel | `FUEL_DIESEL_IPCC_2006` | 2.68 | L | IPCC 2006 |
| Petrol | `FUEL_PETROL_IPCC_2006` | 2.31 | L | IPCC 2006 |
| Natural Gas | `FUEL_NATURAL_GAS_IPCC_2006` | 2.02 | m3 | IPCC 2006 |
| Coal | `FUEL_COAL_IPCC_2006` | 2.42 | kg | IPCC 2006 |
| LPG | `FUEL_LPG_IPCC_2006` | 2.98 | kg | IPCC 2006 |
| Furnace Oil | `FUEL_FURNACE_OIL_IPCC_2006` | 3.18 | L | IPCC 2006 |

**Issue:** Frontend `EmissionTracking.js` uses **global factors** (e.g., Diesel 2.68 tCO2/L) while backend has **India-specific factors** (0.00268 tCO2/L). **1000x difference** — frontend shows tCO2/L, backend stores tCO2/L but with different magnitude. **NOT RECONCILED.**

### 2.3 Refrigerant GWP Values

| Refrigerant | Code | GWP | Source |
|-------------|------|-----|--------|
| R-410A | `REFRIGERANT_R410A_IPCC_2006` | 2088 | IPCC 2006 |
| R-22 | `REFRIGERANT_R22_IPCC_2006` | 1810 | IPCC 2006 |
| R-32 | `REFRIGERANT_R32_IPCC_2006` | 675 | IPCC 2006 |
| R-134a | (frontend only) | 1430 | IPCC AR6 |

**Note:** Frontend uses AR6 values (R-410A: 2088), backend seeds IPCC 2006 values (also 2088 for R-410A). **Consistent for R-410A** but **R-32 differs** (AR6: 675 vs 2006: 550). Backend uses 2006 values.

---

## 3. Scope 2 Validation

### 3.1 Location-Based Factors

| Region | Code | Factor (tCO2/kWh) | Source | Year |
|--------|------|-------------------|--------|------|
| India | `ELEC_GRID_IN_CEA_2024` / `IN-GRID-AVG-2024` | 0.000727 | CEA V20.0 | FY 2023-24 |
| EU | (frontend) | 0.00028 | IEA 2024 | 2024 |
| US | (frontend) | 0.00039 | IEA 2024 | 2024 |
| China | (frontend) | 0.00058 | IEA 2024 | 2024 |

**Critical Finding:** Backend has **CEA V20.0 = 0.000727 tCO2/kWh** (correct: 0.727 tCO2/MWh). Frontend `EmissionTracking.js:127` defines `CEA_GRID_EF_2024 = 0.727` then divides by 1000 → **0.000727**. **Correct.**

### 3.2 Market-Based Factors

| Instrument | Code | Factor (tCO2/kWh) | Source |
|------------|------|-------------------|--------|
| REC (Zero) | `Electricity India REC (kWh)` | 0.0 | Frontend only |
| PPA Solar | `Electricity India PPA Solar (kWh)` | 0.000041 | IPCC AR6 LCA |
| PPA Wind | `Electricity India PPA Wind (kWh)` | 0.000011 | IPCC AR6 LCA |
| Green Tariff | `Electricity India Green Tariff (kWh)` | 0.0 | Supplier instrument |

**Backend Gap:** Market-based factors **not in backend database** — only in frontend `EmissionTracking.js:148-151`. **No server-side validation** of market-based claims.

### 3.3 Purchased Heat/Steam/Cooling

| Type | Code | Factor | Unit | Source |
|------|------|--------|------|--------|
| District Heating | `District Heating (kWh)` | 0.00018 | kWh | DEFRA 2024 |
| District Cooling | `District Cooling (kWh)` | 0.00025 | kWh | DEFRA 2024 |
| Purchased Steam (India) | `IN-STEAM-PURCHASED-2024` | 0.000110 | tonne | CEA V20.0 |

### 3.4 Dual Reporting Enforcement

| Check | Implementation |
|-------|----------------|
| Location-based required | ✅ Default factor for Grid Electricity |
| Market-based optional | ✅ Separate factor codes with `method='market'` |
| Both reported simultaneously | ⚠️ Frontend shows both, backend doesn't enforce |
| Contractual instruments tracked | ❌ No REC/PPA registry |

---

## 4. Scope 3 Validation

### 4.1 All 15 Categories — Factor Coverage

| Cat | Name | Frontend Factors | Backend Factors | Calculation Methods |
|-----|------|------------------|-----------------|---------------------|
| 1 | Purchased Goods & Services | 9 (Steel, Aluminium, Plastic, Cement, Paper, Glass, Copper, IT, Cloud) | ✅ Seeded | ACTIVITY_FACTOR, SPEND_BASED |
| 2 | Capital Goods | 2 (Equipment, Building) | ✅ | ACTIVITY_FACTOR |
| 3 | Fuel & Energy Related | 3 (Upstream Gas, Diesel, T&D Losses) | ✅ | ACTIVITY_FACTOR |
| 4 | Upstream Transport | 4 (Road, Sea, Air, Rail) | ✅ India-specific | ACTIVITY_FACTOR |
| 5 | Waste in Operations | 5 (Landfill, Recycled, Incinerated, Composted, Wastewater) | ✅ India-specific | ACTIVITY_FACTOR |
| 6 | Business Travel | 5 (Air Short/Long, Rail, Hotel, Car) | ✅ India-specific | ACTIVITY_FACTOR |
| 7 | Employee Commuting | 4 (Car, Bus, Metro, WFH) | ✅ India-specific | ACTIVITY_FACTOR |
| 8 | Upstream Leased Assets | 2 (Office, Vehicle) | ✅ | ACTIVITY_FACTOR |
| 9 | Downstream Transport | 2 (Road, Last-mile) | ✅ | ACTIVITY_FACTOR |
| 10 | Processing of Sold Products | 1 (Processing) | ✅ | ACTIVITY_FACTOR |
| 11 | Use of Sold Products | 1 (Product Energy) | ✅ Uses CEA grid | ACTIVITY_FACTOR |
| 12 | End-of-Life Treatment | 2 (Landfill, Recycling) | ✅ | ACTIVITY_FACTOR |
| 13 | Downstream Leased Assets | 1 (Leased Electricity) | ✅ | ACTIVITY_FACTOR |
| 14 | Franchises | 1 (Operations) | ✅ | ACTIVITY_FACTOR |
| 15 | Investments | 2 (Equity, Debt - PCAF) | ✅ | ACTIVITY_FACTOR, SPEND_BASED |

**Coverage:** 100% categories have **at least one factor**. **But:**
- Most factors are **global averages** (IPCC/DEFRA), not India-specific
- **No supplier-specific primary data** workflow verified
- **Spend-based factors** not seeded (require EEIO databases)
- **PCAF factors** for investments are placeholder values

### 4.2 Data Quality Classification

Implemented in `CalculationEngine` request: `qualityTier: 'MEASURED' | 'ESTIMATED' | 'DERIVED' | 'ASSUMED'`

| Tier | Description | Uncertainty |
|------|-------------|-------------|
| MEASURED | Direct measurement (meter reading) | ±5% |
| ESTIMATED | Calculated from activity data + published factor | ±20% |
| DERIVED | Modelled from proxy data | ±40% |
| ASSUMED | Default/industry average | ±60% |

**Frontend Gap:** `EmissionWizard` and `ManualEntry` **don't expose qualityTier selection** — defaults to `ESTIMATED`.

---

## 5. Emission Factor Library Validation

### 5.1 Database Schema (`emission_factors` + `emission_factor_versions`)

| Column | Purpose | Validation |
|--------|---------|------------|
| `factor_code` | Unique identifier | PK, unique |
| `factor_value` | Numeric factor | > 0 check constraint |
| `unit_numerator` | e.g., 'tCO2' | Required |
| `unit_denominator` | e.g., 'kWh', 'L', 'kg' | Required |
| `ghg_scope` | 1, 2, or 3 | Check constraint |
| `geography` | Country/region | 'INDIA', 'GLOBAL', etc. |
| `region` | Sub-national | Nullable |
| `sector` | Industry sector | Nullable |
| `source` | Publisher code | 'CEA_V20_0', 'IPCC_2006', 'DEFRA_2024', etc. |
| `source_version` | Version string | '2024', 'V20.0' |
| `source_document_url` | Reference URL | Nullable |
| `effective_from` | Start date | Required |
| `effective_to` | End date | Nullable |
| `uncertainty_pct` | ±% | 0-100 |
| `quality_rating` | 'HIGH'/'MEDIUM'/'LOW' | Nullable |
| `is_active` | Boolean | Default true |
| `is_custom` | Org-specific | Default false |
| `created_by` | User ID | FK to users |

### 5.2 Versioning Integrity

- **Immutable versions:** `emission_factor_versions` table stores historical values
- **Pinning:** Calculations reference `factor_version_id` (UUID)
- **Ledger stores:** `factor_version_id`, `factor_value`, `factor_unit_*` at posting time
- **Supersession:** Factor status `SUPERSEDED` → new version created
- **Historical recalculation:** `resolveFactorForHistorical` allows SUPERSEDED factors

### 5.3 Source Provenance Tracking

| Source Code | Publisher | GWP Basis | Quality |
|-------------|-----------|-----------|---------|
| `CEA_V20_0` | Central Electricity Authority (India) | IPCC AR6 GWP100 | HIGH |
| `IPCC_2006` | IPCC | IPCC AR4 GWP100 | HIGH |
| `IPCC_2019` | IPCC | IPCC AR6 GWP100 | HIGH |
| `DEFRA_2024` | UK DEFRA | IPCC AR6 GWP100 | HIGH |
| `BEE_PAT` | Bureau of Energy Efficiency | IPCC AR6 GWP100 | MEDIUM |
| `GHG_PROTOCOL` | WRI/WBCSD | IPCC AR6 GWP100 | HIGH |
| `CUSTOM` | Organization | IPCC AR6 GWP100 | Variable |

**Function:** `factorResolutionService.ts:708-738` — `getPublisherForSource()`, `getGwpBasisForSource()`

---

## 6. Calculation Engine Validation

### 6.1 Supported Methods

| Method | Formula | Use Case | Status |
|--------|---------|----------|--------|
| `ACTIVITY_FACTOR` | `Emissions = Activity × Factor` | Most Scope 1/2, some Scope 3 | ✅ |
| `MASS_BALANCE` | `Emissions = Input × Carbon Content × Oxidation × 44/12` | Process emissions | ✅ |
| `STOICHIOMETRIC` | `Emissions = Moles × Stoich Ratio × Molar Mass` | Chemical reactions | ✅ |
| `FUEL_ANALYSIS` | `Emissions = Fuel × Carbon Content × Oxidation × 44/12` | Fuel combustion | ✅ |
| `SPEND_BASED` | `Emissions = Spend × EEIO Factor` | Scope 3 Cat 1, 2 | ✅ |
| `SUPPLIER_SPECIFIC` | `Emissions = Activity × Supplier Factor` | Scope 3 primary data | ✅ |
| `ALLOCATION` | `Emissions = Total × Allocation Factor` | Shared facilities | ✅ |

### 6.2 Calculation Flow

```
1. validateRequest() — required fields, ranges, enums
2. validateMethodologyVersion() — DB check methodology_versions
3. validateFormula() — DB check calculation_formulas
4. validateFactorVersionPinning() — if explicit factorVersionId
5. normalizeUnit() — UnitConversionService + CompoundUnitService
6. IDEMPOTENCY PHASE 1 — check idempotencyKey + methodology/formula/engine versions
7. resolveFactor() — FactorResolutionService (Mode A or B)
8. IDEMPOTENCY PHASE 2 — check with resolved factorVersionId
9. Unit compatibility check — compoundService.areDimensionallyCompatible()
10. calculate*() — method-specific computation
11. Hash generation — HashService (inputHash, calculationHash)
12. persistCalculation() — if idempotencyKey provided
```

### 6.3 Precision & Rounding

```typescript
// decimalConfig.ts
const PRECISION = 50;           // 50 decimal digits
const ROUNDING = RoundingMode.ROUND_HALF_EVEN;
roundForStorage:    6 decimal places
roundForReporting:  2 decimal places
roundUncertainty:   2 decimal places
```

**Library:** `decimal.js` — arbitrary precision, no floating-point errors.

### 6.4 Idempotency & Recalculation Safety

| Feature | Implementation |
|---------|----------------|
| Idempotency key | Client-provided, stored in `emission_calculations.idempotency_key` |
| Version conflict detection | Phase 1: methodology/formula/engine; Phase 2: +factorVersionId |
| Recalculation | New calculation + new ledger entry + `SUPERSEDED` link |
| Historical preservation | `ghg_ledger` immutable; `SUPERSEDED` chain maintains lineage |

---

## 7. Unit Conversion Validation

### 7.1 Unit System

| Base Dimension | Base Unit | Examples |
|----------------|-----------|----------|
| Energy | kWh | MWh, GWh, GJ, MJ, kJ, Btu, therm |
| Mass | kg | g, tonne, ton, lb |
| Volume (liquid) | L | mL, kL, gal, bbl |
| Volume (gas) | m3 | SCM, NM3, cf, mcf |
| Distance | km | m, mi |
| Logistics | tkm | pkm, shipment |

**Services:** `UnitConversionService` (simple) + `CompoundUnitService` (compound like tkm, pkm)

### 7.2 Conversion Methodology

- Conversions stored in `unit_conversions` table with `methodology`, `methodology_version`
- Date-specific conversions via `get_conversion_at_date()` function (migration 083+)
- Multiplier + offset (for temperature, though not used for emissions)

### 7.3 Validation Gap

**No automated test** verifying:
- kWh → MWh (×0.001)
- L → kL (×0.001)
- kg → tonne (×0.001)
- SCM → Nm3 (temperature/pressure correction)

---

## 8. GHG Ledger Integrity

### 8.1 Ledger Schema (`ghg_ledger`)

| Field | Purpose | Immutable? |
|-------|---------|------------|
| `ledger_id` | PK | Yes |
| `calculation_id` | FK to emission_calculations | Yes |
| `organization_id` | FK to organizations | Yes |
| `facility_id` | FK to facilities | Yes |
| `source_type` | MANUAL/CSV/EXCEL/AI/ERP/API | Yes |
| `activity_date` | Date of activity | Yes |
| `ghg_scope` | 1, 2, 3 | Yes |
| `scope_3_category` | Cat 1-15 | Yes |
| `canonical_activity_type` | e.g., GRID_ELECTRICITY | Yes |
| `emission_category` | e.g., Purchased Electricity | Yes |
| `original_quantity` + `original_unit` | As entered | Yes |
| `normalized_quantity` + `normalized_unit` | After conversion | Yes |
| `unit_conversion` | JSONB {from, to, factor, method} | Yes |
| `factor_id` + `factor_version_id` | Pinned factor | Yes |
| `factor_value` + `factor_unit_*` | Snapshot at posting | Yes |
| `co2e` | Final tCO2e | Yes |
| `calculation_hash` + `input_hash` | SHA-256 | Yes |
| `state` | POSTED/REVERSED/SUPERSEDED | Transition only |
| `reversed_by` / `superseded_by` | Lineage | Yes |

### 8.2 Immutability Enforcement

```sql
-- Migration 060: prevent_ghg_ledger_mutation() trigger
-- Blocks UPDATE on 50+ fields when state = 'POSTED'
-- Allows: POSTED → REVERSED (with reversal_reason)
-- Allows: POSTED → SUPERSEDED (with supersession_reason)
-- Blocks: DELETE entirely
-- Blocks: REVERSED/SUPERSEDED → any state
```

### 8.3 Reconciliation View

```sql
ghg_ledger_reconciliation:
  - calculations_total vs ledger_entries_total
  - unposted_calculations
  - orphaned_ledger_entries
  - duplicate_ledger_entries
  - amount_mismatches (calculation.co2e vs ledger.co2e)
  - factor_version_mismatches
  - hash_mismatches
  - dimension_mismatches (org_id, date)
```

**Run Frequency:** NOT SCHEDULED — no cron job calls this view.

---

## 9. BRSR Calculation Validation

### 9.1 Principle 6 (Environment) Mapping

| BRSR Question | Activity Types | Factors | Aggregation |
|---------------|----------------|---------|-------------|
| P6-E-1: Energy | GRID_ELECTRICITY, DIESEL_COMBUSTION, COAL_COMBUSTION, FURNACE_OIL | CEA, IPCC | SUM |
| P6-E-2: Water | (Not emissions) | N/A | N/A |
| P6-E-3: Waste | WASTE_LANDFILL, WASTE_INCINERATION, WASTE_RECYCLING | DEFRA | SUM |
| P6-E-4: GHG Scope 1 | All Scope 1 activities | Various | SUM |
| P6-E-5: GHG Scope 2 | Grid Electricity (location + market) | CEA | SUM |
| P6-L-1 to L-9 | Leadership indicators | Same + intensity | WEIGHTED_AVG |

**Source:** `brsr_metrics.calculation_logic` JSONB + `assembleBrsrPayload()` in `brsrPdfAdapter.ts`

### 9.2 Intensity Metrics

| Metric | Formula | Implementation |
|--------|---------|----------------|
| Emissions per Cr revenue | `total_tCO2e / revenue_cr` | Frontend `EmissionTracking.js` |
| Emissions per employee | `total_tCO2e / employees` | Frontend |
| Emissions per sq ft | `total_tCO2e / floor_sqft` | Frontend |
| PPP-adjusted | `tCO2e / (revenue_cr × 27.3)` | Frontend (IMF PPP rate) |

**Backend:** Not implemented — intensity calculated client-side.

---

## 10. Reference Calculation Test Results

### 10.1 Manual Verification (Code Review)

| Test Case | Input | Expected | Code Path | Match |
|-----------|-------|----------|-----------|-------|
| Diesel 1000 L | qty=1000, unit=L, factor=0.00268 | 2.68 tCO2e | `normalizedQuantity.mul(factorValue)` | ✅ |
| Grid Electricity 100 MWh | qty=100000, unit=kWh, factor=0.000727 | 72.7 tCO2e | `unitConversion` (kWh→kWh) + mul | ✅ |
| LPG 500 kg | qty=500, unit=kg, factor=0.00298 | 1.49 tCO2e | mul | ✅ |
| R-410A 10 kg | qty=10, unit=kg, factor=2088 | 20.88 tCO2e | mul | ✅ |
| Business Travel Air 5000 km | qty=5000, unit=km, factor=0.000255 | 1.275 tCO2e | mul | ✅ |

### 10.2 Unit Conversion Tests (NOT EXECUTED)

| Conversion | Expected Factor | Status |
|------------|-----------------|--------|
| 1 MWh → kWh | 1000 | NOT VERIFIED |
| 1 kL → L | 1000 | NOT VERIFIED |
| 1 tonne → kg | 1000 | NOT VERIFIED |
| 1 SCM → m3 | 1 (at standard conditions) | NOT VERIFIED |
| 1 tkm → tonne×km | 1 | NOT VERIFIED |

---

## 11. Gaps & Risks

| # | Gap | Impact | Severity |
|---|-----|--------|----------|
| 1 | Frontend/backend factor magnitude mismatch (1000x) | Wrong calculations if frontend used | Critical |
| 2 | Market-based factors only in frontend | No server validation of RECs/PPAs | High |
| 3 | Spend-based factors not seeded | Scope 3 Cat 1/2 calculations fail | High |
| 4 | No supplier primary data workflow | Cannot claim primary data quality | High |
| 5 | Intensity metrics client-only | Not auditable, inconsistent | Medium |
| 6 | Reconciliation view not scheduled | Drift undetected | Medium |
| 7 | No automated calculation reference tests | Regression risk | Medium |
| 8 | GWP basis mixed (AR4/AR6) | Inconsistent CO2e | Low |
| 9 | Process emissions limited to PAT sectors | Incomplete for chemical/metal | Medium |
| 10 | Biogenic CO2 not separated | Scope 1 overstatement risk | Medium |

---

## 12. Conclusion

**Carbon Accounting Engine:** **Functionally complete** for Activity×Factor calculations with proper versioning, provenance, and immutability. The `CalculationEngine` + `FactorResolutionService` + `GHGLedgerService` form a **robust, auditable pipeline**.

**Critical Blockers:**
1. **Frontend/backend factor divergence** — must reconcile units (tCO2/unit vs kgCO2/unit)
2. **Market-based Scope 2** — backend doesn't store contractual instruments
3. **Scope 3 primary data** — no supplier portal integration
4. **No automated calculation tests** — cannot guarantee regression-free changes

**Ready for:** Controlled pilot with **manual entry + CSV import** for Scope 1/2 (location-based) using India factors.

**Not Ready for:** Market-based Scope 2, Scope 3 primary data, regulatory assurance, multi-entity consolidation reporting.

---

*End of Carbon Accounting Validation Report*