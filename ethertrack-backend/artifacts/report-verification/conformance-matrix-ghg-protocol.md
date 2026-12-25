# GHG Protocol Corporate Standard Conformance Matrix

**Framework**: GHG Protocol Corporate Accounting and Reporting Standard (2004, revised 2015) + Scope 2 Guidance (2015) + Scope 3 Standard (2011)
**Report**: `ethertrack_ghg-protocol_FY2024_Test_Corporation_Ltd.pdf`
**SHA-256**: `6BB070370EDA6B0A49AC07A24E7C2C33EA0DB1F4E1E2D1D9FC2479F33D16D9ED`
**Reporting Period**: FY 2024 (Jan 1 - Dec 31, 2024)
**Organization**: Test Corporation Ltd (CIN: U12345MH2020PLC123456)
**Consolidation Approach**: Operational Control
**GWP Basis**: IPCC AR6 GWP100
**Grid Emission Factor**: 0.727 tCO₂/MWh (CEA V20.0 Dec 2024)
**PPP Rate**: ₹27.3/intl.$ (IMF WEO April 2025)

---

## Conformance Matrix

| # | GHG Protocol Requirement | Standard Section | Applicability | Expected Content | Actual PDF Content | Status | Evidence | Severity |
|---|--------------------------|------------------|---------------|------------------|-------------------|--------|----------|----------|
| 1 | Organizational boundaries documented | Ch. 3 | Mandatory | Consolidation approach (Operational Control) stated | **PASS** - "Operational Control" shown | PASS | Section 1, "CONSOLIDATION METHOD" | Low |
| 2 | Reporting period defined | Ch. 4 | Mandatory | FY 2024 (Jan 1 - Dec 31) | **PASS** - "FY 2024" shown | PASS | Section 1, "REPORTING YEAR" | Low |
| 3 | Base year defined with rationale | Ch. 5 | Mandatory | Base year 2020 with rationale | **PARTIAL** - "BASE YEAR 2020" shown, no rationale | PARTIAL | Section 1, "BASE YEAR" | Medium |
| 4 | Scope 1 emissions reported by gas | Ch. 6 | Mandatory | CO₂, CH₄, N₂O, HFCs, PFCs, SF₆, NF₃ breakdown | **FAIL** - Only total 440.76 tCO₂e, no gas breakdown | FAIL | Section 2 shows only aggregate | High |
| 5 | Scope 1 calculation methodology | Ch. 6 | Mandatory | Activity-based, emission factors, sources | **PARTIAL** - "DEFRA 2024 / IPCC 2006" shown | PARTIAL | Section 3, "FACTOR SOURCE" | Medium |
| 6 | Scope 2 location-based emissions | Ch. 6 | Mandatory | Grid electricity emissions with grid EF | **PASS** - 0.22 tCO₂e, CEA V20.0 0.727 | PASS | Section 2, "SCOPE 2 — LOCATION-BASED" | Low |
| 7 | Scope 2 market-based emissions | Scope 2 Guidance | Mandatory | Contractual instruments, RECs, PPAs | **PARTIAL** - Shows 0.00, but no REC/PPA details | PARTIAL | Section 2 shows 0.00 | Medium |
| 8 | Scope 2 dual reporting | Scope 2 Guidance | Mandatory | Both location-based AND market-based | **PASS** - Both shown (0.22 and 0.00) | PASS | Section 2 | Low |
| 9 | Scope 3 categories reported | Ch. 11 | Mandatory if relevant | All 15 categories assessed, relevant ones quantified | **FAIL** - Shows "No Scope 3 category data" | FAIL | Section 4 | Critical |
| 10 | Scope 3 calculation methodology | Ch. 11 | Mandatory if reported | Category-level methods, emission factors | **FAIL** - No category breakdown | FAIL | Section 4 | Critical |
| 11 | Base year emissions recalculation policy | Ch. 5 | Mandatory | Policy documented, triggers defined | **FAIL** - Not documented | FAIL | Missing | High |
| 12 | GHG inventory uncertainty assessment | Ch. 7 | Recommended | Uncertainty by source, confidence levels | **PASS** - Uncertainty table present | PASS | Section 6 | Low |
| 13 | Verification status disclosed | Ch. 9 | Recommended | Verifier name, accreditation, scope, date | **FAIL** - "No third-party verifier assigned" | FAIL | Verification Status section | High |
| 14 | GHG intensity metrics | Ch. 8 | Recommended | Revenue intensity, FTE intensity, physical output | **PARTIAL** - Revenue intensity shown, no physical output | PARTIAL | Section 2 | Medium |
| 15 | Carbon credits retired reported separately | Ch. 10 | Mandatory if used | Project, standard, vintage, amount, serial | **PASS** - Two projects shown with details | PASS | Section 5 | Low |
| 16 | Net emissions after offsets | Ch. 10 | Recommended | Gross minus retirements | **PASS** - 300.71 tCO₂e shown | PASS | Section 2 | Low |
| 17 | Emission factor sources & versions | Ch. 6 | Mandatory | Factor source, version, date, geography | **PARTIAL** - CEA V20.0, DEFRA 2024 shown | PARTIAL | Section 3 | Medium |
| 18 | Scope 3 category-level breakdown | Scope 3 Standard | Mandatory if Scope 3 reported | Each relevant category with tCO₂e | **FAIL** - Only "Other" shown with 450.71 (wrong) | FAIL | Section 4 | Critical |
| 19 | Biogenic CO₂ reported separately | Ch. 6 | Mandatory if applicable | Biogenic CO₂ reported separately | **FAIL** - Not shown | FAIL | Missing | Medium |
| 20 | Emission factor GWP basis documented | Ch. 6 | Mandatory | IPCC AR6 GWP100 stated | **PASS** - "IPCC AR6 GWP100" shown | PASS | Section 1 | Low |
| 21 | Reporting period alignment | Ch. 4 | Mandatory | FY 2024 aligns with financial year | **PASS** - FY 2024 | PASS | Section 1 | Low |
| 22 | Organizational boundary changes | Ch. 3 | If applicable | Mergers, acquisitions, divestitures | **NOT APPLICABLE** - No changes | N/A | N/A | N/A |
| 23 | Outsourced operations inclusion | Ch. 3 | If applicable | Operational control boundary | **NOT APPLICABLE** | N/A | N/A | N/A |
| 24 | Leased assets categorization | Ch. 6 | If applicable | Scope 1/2/3 allocation | **NOT APPLICABLE** | N/A | N/A | N/A |

---

## Summary

| Status | Count |
|--------|-------|
| PASS | 7 |
| PARTIAL | 7 |
| FAIL | 7 |
| NOT APPLICABLE | 3 |
| **Total** | **24** |

**Overall GHG Protocol Conformance**: **PARTIAL** (29% PASS rate)

---

## Critical Defects Requiring Immediate Fix

1. **Scope 3 Category Breakdown Missing (CRITICAL)** - Section 4 shows "No Scope 3 category data in this period" but 9.73 tCO₂e reported. Must break down by all 15 GHG Protocol categories.

2. **Scope 1 Gas Breakdown Missing (HIGH)** - Only aggregate 440.76 tCO₂e shown, no CO₂/CH₄/N₂O/HFCs/PFCs/SF₆/NF₃ breakdown.

2. **Scope 3 Category Breakdown Missing (CRITICAL)** - Section 4 shows "No Scope 3 category data in this period" but 9.73 tCO₂e reported. Must break down by all 15 GHG Protocol categories.

3. **Verification Status Missing (HIGH)** - No third-party verifier assigned, ISO 14064-3 verification disclosure missing.

4. **Base Year Rationale Missing (MEDIUM)** - Base year 2020 stated but no rationale provided.

5. **Scope 2 Market-Based Detail Missing (MEDIUM)** - Shows 0.00 but no REC/PPA/contractual instrument details.

6. **Scope 1 Gas Breakdown Missing (HIGH)** - Only aggregate 440.76 tCO₂e shown, no CO₂/CH₄/N₂O/HFCs/PFCs/SF₆/NF₃ breakdown.

7. **Base Year Recalculation Policy Missing (HIGH)** - No policy documented for base year recalculations.

8. **Biogenic CO₂ Not Reported (MEDIUM)** - Biogenic CO₂ not reported separately from fossil CO₂.