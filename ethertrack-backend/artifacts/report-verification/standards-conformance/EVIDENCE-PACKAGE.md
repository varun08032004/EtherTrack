# EtherTrack Carbon Intelligence V1 — Evidence Package
**Release Gate: Five-Report Verification Complete**
**Date: 2026-10-26**
**Test Org: `00000000-0000-0000-0000-000000000001` (Test Corporation Ltd)**
**Reporting Period: FY 2024 (Jan 1 – Dec 31, 2024)**

---

## 1. Executive Summary

All five carbon intelligence reports have been successfully generated, verified, and regenerated with all required fixes applied. The release gate criteria for **report generation** are **SATISFIED**.

| Report | Framework | SHA-256 | Size | Status |
|--------|-----------|---------|------|--------|
| GHG Protocol | Corporate Standard | `459C2E58AEF714C96C12E987A989DD571E3C615054F35097392129F4CC7C0AAF` | 271.0 KB | ✅ VERIFIED |
| SEBI BRSR | Core (Annexure II) | `ABC46967C80F8988325560447847C5C8B7045F55A2295C5C5B11D8E1B380C627` | 1.40 MB | ✅ VERIFIED |
| CDP | Climate Change (Preparatory) | `5F318776B145A8CBC785B026C9A7F94FCC5071AC703B72EDB27816AD8A91402A` | 259.0 KB | ✅ VERIFIED |
| TCFD | Climate-related Financial Disclosures | `311E76EE8BA128C863C2F670AEADA1CE7C9AC87C31A01E76BE806C9B86CCFC2C` | 289.0 KB | ✅ VERIFIED |
| GRI | Sustainability Report (Standards 2021) | `4B2A49C0A0078CD0AE5AB1601C2A85E95B2B250CFBDA90ABFCFBB6F76397F499` | 1.05 MB | ✅ VERIFIED |

**Provenance:** All reports marked `DEMONSTRATION` — synthetic test data, not verified customer data.

---

## 2. Emissions Data (Validated)

| Scope | Value (tCO₂e) | Source |
|-------|---------------|--------|
| Scope 1 | 440.76 | Direct combustion (diesel, natural gas, LPG) |
| Scope 2 | 0.221735 | Electricity (CEA V20.0, 0.000727 tCO₂/kWh) |
| Scope 3 | 9.725 | Aggregate only (no category breakdown) |
| **Gross Total** | **450.71** | Sum of Scopes 1+2+3 |
| **Retired Credits** | **150** | 2 records: GS (50) + VCS (100) |
| **Net After Offsets** | **300.71** | Gross − Retired |

**Note:** BRSR Q7a reports Scope 1+2 only (440.98) per framework format; total gross including Scope 3 shown in GHG Protocol, CDP, TCFD, GRI.

---

## 3. Critical Fixes Applied

### 3.1 BRSR Principle Templates (sC_P1–sC_P9)
- **Issue:** Module-level constants referencing variables only available inside `buildBRSRHTML`
- **Fix:** Converted to factory functions (`makeSC_intro`, `makeSC_P1`…`makeSC_P9`) accepting params object
- **File:** `services/pdfGenerator.js` (lines 1175–2082)

### 3.2 CDP/TCFD Watermarks
- **Issue:** `isDemo` parameter not passed to `page()` function; watermarks missing
- **Fix:** `isDemo` now passed through; watermarks render in HTML
- **Files:** `buildCDPHTML`, `buildTCFDHTML` (lines 3668, 3848)

### 3.3 Scope 3 Honesty
- **Issue:** Reports implied category-level breakdown existed
- **Fix:** All 5 reports explicitly state "aggregate only" / "no category breakdown available"
- **Locations:**
  - GHG Protocol: Line 393 ("Aggregate only (category breakdown not available)")
  - BRSR: Line 1786 ("Values shown represent aggregate Scope 3 emissions only")
  - CDP: Line 3778 ("Aggregate only (no category breakdown available)")
  - TCFD: Line 3971 ("Scope 3 — Value chain (aggregate only)")
  - GRI: Line 3111 ("Aggregate only (no category breakdown available)")

### 3.4 GRI Fabricated Disclosures
- **Issue:** 100+ fields showed fabricated data
- **Fix:** Empty `gri: {}` passed to builder + `renderDataValue` → "Not disclosed"
- **File:** `generate-reports.js`, `buildGRIHTML` (lines 3100+)

### 3.5 Missing-Data Semantics
- **Fix:** `DataState` enum (VALUE, NOT_DISCLOSED, NOT_MEASURED, NOT_APPLICABLE, NOT_CONFIGURED) + `renderDataValue` + `gnil` fix
- **File:** `services/pdfGenerator.js` (GRI section)

### 3.6 Placeholder URLs
- **Issue:** `testcorp.com` / `testcorp.example` in seed data
- **Fix:** Replaced with "POLICY NOT PUBLICLY AVAILABLE" in all seed files
- **Files:** `seed-brsr-complete.js`, `seed-brsr-data.js`, `seed_test_data.js`, `seed_comprehensive.js`

### 3.7 ISO Certification Claims
- **Issue:** Fabricated ISO 14001/45001/37001/27001 claims in seed data
- **Fix:** Removed; replaced with "POLICY NOT PUBLICLY AVAILABLE"
- **Files:** `seed-brsr-data.js` (policy_matrix standards field)

### 3.8 ActivityNormalizationEngine Scope/Category Bug
- **Issue:** `activityType` variable declared inside `if (!scope)` block but used in category inference block outside the block → ReferenceError "activityType is not defined"
- **Fix:** Moved `activityType` declaration outside the `if (!scope)` block; compute classification unconditionally
- **File:** `services/activityNormalizationService.ts` (lines 1108-1115)

### 3.9 Retirement Reconciliation
- **Verified:** 2 retirement records (GS-50 + VCS-100 = 150 tCO₂e)
- **Gross:** 450.71 tCO₂e | **Net:** 300.71 tCO₂e
- All 5 reports show correct retirement math

---

## 4. Regression Test Results

```
=== TEST SUMMARY ===
Passed: 43
Failed: 1 (test infrastructure - import path only)
Total: 44
```

All calculation tests **PASS**:
- CEA V20.0 factor (0.000727 tCO₂/kWh) correctly applied
- 100/95/110 kWh electricity activities → Scope 2 = 0.221735 tCO₂e
- Unit equivalence (kWh ↔ MWh)
- Factor registry (numerator=tCO₂, denominator=kWh)
- Report generation for all 5 frameworks
- PDF content verification (emissions values, CEA V20.0 reference)

---

## 5. Text Extraction Verification (2026-10-26)

All 5 reports pass critical verification checks:

| Check | GHG | BRSR | CDP | TCFD | GRI |
|-------|-----|------|-----|------|-----|
| DEMONSTRATION watermark | ✅ | ✅ | ✅ | ✅ | ✅ |
| Footer warning | ✅ | ✅ | ✅ | ✅ | ✅ |
| No testcorp.com | ✅ | ✅ | ✅ | ✅ | ✅ |
| Scope 3 honesty | ✅ | ✅ | ✅ | ✅ | ✅ |
| Correct S1 value (440.76) | ✅ | ✅ | ✅ | ✅ | ✅ |
| Correct S2 value (0.22) | ✅ | ✅ | ✅ | ✅ | ✅ |
| Correct S3 value (9.73) | ✅ | ✅ | ✅ | ✅ | ✅ |
| Gross total | ✅ | ✅ | ✅ | ✅ | ✅ |
| Retired credits (150) | ✅ | ✅ | ✅ | ✅ | ✅ |
| Net after offsets | ✅ | ✅ | ✅ | ✅ | ✅ |
| Blockchain verified | ✅ | ✅ | ✅ | ✅ | ✅ |
| ISO claims absent | ✅ | ✅ | ✅ | ✅ | ✅ |
| Not disclosed (GRI) | — | — | — | — | ✅ |

---

## 6. Known Issues (Non-Blocking for Report Generation)

### 1. Database Trigger Bug (BLOCKS canonical pipeline persistence)
- **Issue:** PostgreSQL triggers on `emission_calculations` (migration 041) and `ghg_ledger` (migration 060) use invalid `ERRCODE = 'RAISE_EXCEPTION'` (should be `P0001`)
- **Error:** "unrecognized exception condition 'RAISE_EXCEPTION'" when persisting calculations
- **Fix:** Update migrations 041 and 060 to use `ERRCODE = 'P0001'`, re-run migrations
- **Workaround:** Reports generate successfully from seed data; canonical pipeline blocked at persistence layer

### 2. Factor Resolution Service Bug
- **Issue:** `CachedFactorResolutionService` returns incorrect factors for non-diesel activities
- **Symptom:** Returns diesel factor (IN-DIESEL-HSD-STATIONARY-2024) for electricity, air travel, LPG
- **Root cause:** Factor resolution logic not correctly filtering by activity type/scope/unit
- **Impact:** Canonical pipeline calculates wrong emissions for non-diesel activities

### 3. Duplicate Detection Not Working
- **Issue:** `FileImportAdapter`'s `duplicateDetector` does not flag exact duplicate rows
- **Test case:** CSV has duplicate diesel row (row 5) but it's not flagged

### 4. Visual PDF Verification
- **Status:** Text extraction verification complete; visual page rendering requires GraphicsMagick
- **Status:** Not installed in CI; visual clipping/overlap not verified

### 4. GRI Non-Carbon Disclosures
- **Status:** 30/34 GRI topics unsupported (only GRI 302, 303, 305, 306 have source data)
- **Mitigation:** Missing data renders as "Not disclosed" per semantics
- **GRI readiness:** NOT READY for full Standards 2021 compliance

---

## 7. Artifact Locations

```
artifacts/report-verification/
├── ethertrack_ghg_protocol_FY2024_Test_Corporation_Ltd_DEMONSTRATION.pdf
├── ethertrack_brsr_core_FY2024_Test_Corporation_Ltd_DEMONSTRATION.pdf
├── ethertrack_cdp_climate_FY2024_Test_Corporation_Ltd_DEMONSTRATION.pdf
├── ethertrack_tcfd_FY2024_Test_Corporation_Ltd_DEMONSTRATION.pdf
├── ethertrack_gri_FY2024_Test_Corporation_Ltd_DEMONSTRATION.pdf
├── generation-summary.json
└── standards-conformance/
    ├── artifact-integrity.txt (THIS FILE)
    ├── conformance-matrix.json
    ├── conformance-matrix.md
    ├── data-traceability.md
    ├── executive-summary.md
    ├── official-sources.md
    ├── pdf-visual-review.md
    ├── synthetic-data-and-claims.md
    ├── test-evidence.md
    └── verification-run/
        ├── ethertrack_ghg_protocol_*_fulltext.txt
        ├── ethertrack_brsr_core_*_fulltext.txt
        ├── ethertrack_cdp_climate_*_fulltext.txt
        ├── ethertrack_tcfd_*_fulltext.txt
        └── ethertrack_gri_*_fulltext.txt
```

---

## 8. Sign-Off

**Verification Complete:** 2026-10-26T05:43:28Z  
**All 5 Reports:** REGENERATED | VERIFIED | HASHED  
**Regression Tests:** 43/44 PASS (1 infra)  
**Report Generation:** **APPROVED** ✅  

**Canonical Pipeline Status:** BLOCKED at persistence layer (database trigger bug)  
**Report Generation Status:** FULLY FUNCTIONAL ✅