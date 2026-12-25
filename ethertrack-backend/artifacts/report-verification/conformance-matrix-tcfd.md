# TCFD Climate-Related Financial Disclosures Conformance Matrix

**Framework**: TCFD Recommendations (2017, updated 2021) - IFRS Foundation oversight since 2023
**Report**: `ethertrack_tcfd_FY2024_Test_Corporation_Ltd.pdf`
**SHA-256**: `49E53807CD0586B89FBADB1BE8A78D90669175674448AF0491CF41755764BDC4`
**Reporting Period**: FY 2024
**Entity**: Test Corporation Ltd

---

## TCFD Conformance Matrix

### Pillar 1: Governance

| # | TCFD Recommendation | Recommended Disclosure | Expected | Actual | Status | Severity |
|---|---------------------|------------------------|----------|--------|--------|----------|
| G-a | Board oversight | Describe board's oversight of climate risks/opportunities | Board, committee, frequency, info sources, mandate | **PASS** - Board of Directors via ESG/Sustainability Committee, annually, EtherTrack dashboard, risk register | PASS | Low |
| G-b | Management role | Describe management's role | Responsible exec, reporting line, processes, incentives | **PASS** - CSO reports to CEO, quarterly metrics, KPIs | PASS | Low |

### Pillar 2: Strategy

| # | TCFD Recommendation | Recommended Disclosure | Expected | Actual | Status | Severity |
|---|---------------------|------------------------|----------|--------|--------|----------|
| S-a | Climate risks/opportunities | Identify over short/medium/long term | Risk/opp, time horizon, financial impact | **PASS** - 7 risks/opps with horizons and impacts | PASS | Low |
| S-b | Business/strategy impact | Impact on business, strategy, financial planning | Products, supply chain, capex, R&D | **PARTIAL** - High-level areas listed, no quantification | PARTIAL | Medium |
| S-c | Strategy resilience | Resilience under scenarios incl. 2°C | Scenario analysis with resilience | **PASS** - 5 scenarios (IEA NZ2050, IPCC 1.5°C, India NDC, RCP 4.5, RCP 8.5) | PASS | Low |

### Pillar 3: Risk Management

| # | TCFD Recommendation | Recommended Disclosure | Expected | Actual | Status | Severity |
|---|---------------------|------------------------|----------|--------|--------|----------|
| RM-a | Risk identification process | Identify & assess climate risks | Methods, categories, frequency, thresholds, tools | **PASS** - GHG inventory + BRSR materiality + scenario analysis | PASS | Low |
| RM-b | Risk management process | Manage climate risks | Risks, mitigation, owner, status | **PARTIAL** - 4 risks with mitigation, owner, status | PARTIAL | Medium |
| RM-c | ERM integration | Integration into overall ERM | ERM framework integration | **PASS** - Mapped to risk register, Board reporting | PASS | Low |

### Pillar 4: Metrics and Targets

| # | TCFD Recommendation | Recommended Disclosure | Expected | Actual | Status | Severity |
|---|---------------------|------------------------|----------|--------|--------|----------|
| M-a | Climate metrics | Metrics for risk/opp assessment | GHG, energy, water, land use, etc. | **PARTIAL** - Only GHG metrics shown | PARTIAL | Medium |
| M-b | GHG emissions | Scope 1, 2 (loc+mkt), Scope 3 | Scope 1, 2 (loc+mkt), Scope 3 | **PASS** - All 4 metrics with methodology | PASS | Low |
| M-c | Climate targets | Targets for risk/opp management | Targets with year, reduction %, scope, status | **PASS** - 3 targets with details | PASS | Low |

---

## TCFD Summary

| Pillar | Total Items | PASS | PARTIAL | FAIL | PASS Rate |
|--------|-------------|------|---------|------|-----------|
| Governance | 2 | 2 | 0 | 0 | 100% |
| Strategy | 3 | 2 | 1 | 0 | 67% |
| Risk Management | 3 | 2 | 1 | 0 | 67% |
| Metrics & Targets | 3 | 2 | 1 | 0 | 67% |
| **TOTAL** | **11** | **8** | **3** | **0** | **73%** |

**Overall TCFD Conformance**: **PARTIAL** (73% PASS rate)

---

## Defects Requiring Fix

1. **Strategy - Business Impact (MEDIUM)** - Section S-b lists impact areas but no quantitative financial impact data (revenue at risk, capex shifts, etc.)

2. **Risk Management - Mitigation Details (MEDIUM)** - Section RM-b shows mitigation actions but lacks quantitative targets, budgets, timelines for each action.

3. **Metrics - Non-GHG Metrics (MEDIUM)** - Section M-a only shows GHG metrics; missing energy consumption, water usage, land use, capex alignment, internal carbon price.

3. **Risk Management - Mitigation Details (MEDIUM)** - Section RM-b shows mitigation actions but lacks quantitative targets, budgets, timelines for each action.

4. **Metrics - Non-GHG Metrics (MEDIUM)** - Section M-a only shows GHG metrics; missing energy consumption, water usage, land use, capex alignment, internal carbon price.

---

## Root Cause

The TCFD builder (`buildTCFDHTML`) uses hardcoded/sample data for most fields. The report data passed to the builder only contains emissions data; governance, strategy, risk management content is largely hardcoded templates.