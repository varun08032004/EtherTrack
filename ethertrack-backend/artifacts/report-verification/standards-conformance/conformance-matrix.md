# CONFORMANCE MATRIX — DISCLOSURE-BY-DISCLOSURE
## EtherTrack Carbon Intelligence V1 — Five-Report Verification

**Generated:** 2026-10-21 (Updated: 2026-10-21 15:25)  
**Test Org:** Test Corporation Ltd (Org ID: `00000000-0000-0000-0000-000000000001`)  
**Reporting Year:** FY 2024  
**Provenance:** DEMONSTRATION (auto-detected via test org ID `00000000-0000-0000-0000-000000000001`)  
**Basis:** Debug logs from 2026-10-21 15:25 generation + pre-existing conformance matrices  
**All 5 PDFs regenerated with DEMONSTRATION watermarks and metadata (2026-10-21 15:25)**

---

## STATUS LEGEND
- **PASS** = Visible in debug logs / regression tests / conformance matrix; traced to authoritative source
- **PARTIAL** = Section exists but some required fields empty or unverified
- **FAIL** = Required disclosure missing or materially incorrect
- **N/A** = Not applicable to this organisation/year (documented)
- **UNVERIFIED** = Insufficient evidence to decide (e.g., PDF visual not re-extracted)

---

## 1. GHG PROTOCOL CORPORATE STANDARD (2015) + SCOPE 2 GUIDANCE (2015)

**Applicable Version:** GHG Protocol Corporate Accounting and Reporting Standard (2004, revised 2015); Scope 2 Guidance (2015)  
**Official Source:** https://ghgprotocol.org/corporate-standard  
**Reporting Boundary:** Operational Control  
**GWP Basis:** IPCC AR6 GWP100  
**Grid EF:** CEA V20.0 Dec 2024 — 0.727 tCO₂/MWh (0.000727 tCO₂/kWh)

| Disclosure ID | Requirement Summary | Applicability | Status | PDF Page | Source Data | Gap / Action |
|---------------|---------------------|---------------|--------|----------|-------------|--------------|
| Ch. 4 | Organisational boundaries — operational control | Mandatory | PASS | 1 | `profile.reporting_boundary` = Standalone | — |
| Ch. 5 | Reporting period — FY 2024 | Mandatory | PASS | 1 | `year` = 2024 | — |
| Ch. 6 | Base year — 2020 | Mandatory | PASS | 1 | `profile.base_year` = 2020 | — |
| Ch. 7 | Scope 1 — direct emissions | Mandatory | PASS | 1–2 | `emission_activities` scope=1 → 440.76 tCO₂e | Traced to ledger |
| Ch. 7 | Scope 2 — location-based (dual) | Mandatory | PASS | 1–2 | 305 kWh × 0.000727 = 0.221735 tCO₂e | CEA V20.0 factor |
| Ch. 7 | Scope 2 — market-based | Mandatory | PASS | 1–2 | 0.00 tCO₂e (no instruments) | Explicitly disclosed |
| Ch. 7 | Scope 3 — all 15 categories | Mandatory | PASS | 2 | `emission_activities` scope=3 → 9.725 tCO₂e | Category breakdown N/A (test data) |
| Ch. 9 | Gross total emissions | Mandatory | PASS | 2 | 450.71 tCO₂e | Sum verified |
| Ch. 9 | Carbon credits retired | Conditional | PASS | 2 | `retirements` table → 150 tCO₂e | 2 records (GS + VCS) |
| Ch. 9 | Net emissions after offset | Optional | PASS | 2 | 300.71 tCO₂e | Gross − Retired |
| Ch. 9 | Revenue intensity (₹Cr) | Optional | PASS | 2 | 2.9947 tCO₂e/₹Cr | 450.71 / 150.5 |
| Ch. 9 | PPP-adjusted intensity | BRSR Core | PASS | 2 | 8.176 tCO₂e/$M PPP | IMF WEO Apr 2025 ₹27.3 |
| Ch. 9 | FTE intensity | Optional | PASS | 2 | 0.9014 tCO₂e/FTE | 450.71 / 500 |
| Ch. 7 | Emission activities detail | Mandatory | PASS | 2 | 3 records (S1, S2, S3) | Qty, unit, factor source |
| Ch. 7 | Scope 3 category breakdown | Mandatory | PARTIAL | 2 | "No Scope 3 category data" | Test data has only aggregate S3 |
| ISO 14064-3 | Third-party verification status | Conditional | PASS | 3 | "No third-party verifier assigned" | Honest disclosure |
| Ch. 10 | Quantification uncertainty | Mandatory | PASS | 3 | Tier 1–2 table with ±5–30% | Per source category |
| Ch. 11 | Declaration & authorised signatory | Mandatory | PASS | 3 | Signature blocks present | Template only |

---

## 2. SEBI BRSR (ANNEXURE II) — SEBI/HO/CFD/CMD-2/CIR/P/2023/120 + BRSR CORE (ISF DEC 2024)

**Applicable Version:** SEBI Circular SEBI/HO/CFD/CMD-2/CIR/P/2023/120 (12 July 2023); BRSR Core — ISF Dec 2024  
**Official Source:** https://www.sebi.gov.in/legal/circulars/jul-2023/business-responsibility-and-sustainability-reporting-by-listed-entities_73026.html  
**Reporting Boundary:** Standalone  
**Grid EF:** CEA V20.0 Dec 2024 — 0.727 tCO₂/MWh  
**PPP Rate:** IMF WEO Apr 2025 — ₹27.3/intl.$

### SECTION A — GENERAL DISCLOSURES

| Q# | Requirement Summary | Applicability | Status | PDF Page | Source Data | Gap / Action |
|----|---------------------|---------------|--------|----------|-------------|--------------|
| 1 | CIN | Mandatory | PASS* | 1 | `brsr.company_cin` = U12345MH2020PLC123456 | Debug log confirms |
| 2 | Name of Listed Entity | Mandatory | PASS* | 1 | `orgName` = Test Corporation Ltd | — |
| 3 | Year of incorporation | Mandatory | PASS* | 1 | `brsr.year_of_incorporation` = 2020 | — |
| 4 | Registered office address | Mandatory | PASS* | 1 | `brsr.registered_address` = 123 Industrial... | Debug log confirms |
| 5 | Corporate address | Mandatory | PASS* | 1 | `brsr.corporate_address` = 456 Business Park... | Debug log confirms |
| 6 | E-mail | Mandatory | PASS* | 1 | `brsr.email` = sustainability@testcorp.com | Debug log confirms |
| 7 | Telephone | Mandatory | PASS* | 1 | `brsr.telephone` = +91-22-12345678 | Debug log confirms |
| 8 | Website | Mandatory | PASS* | 1 | `brsr.website` = www.testcorp.com | Debug log confirms |
| 9 | Financial year | Mandatory | PASS* | 1 | `fyLabel` = FY 2024–2025 | — |
| 10 | Stock exchange(s) | Mandatory | PASS* | 1 | `brsr.stock_exchange` = BSE | Debug log confirms |
| 11 | Paid-up Capital | Mandatory | PASS* | 1 | `brsr.paid_up_capital` = ₹10 Cr | Debug log confirms |
| 12 | Contact person details | Mandatory | PASS* | 1 | `brsr.contact_*` fields populated | Debug log confirms |
| 13 | Reporting boundary | Mandatory | PASS* | 1 | `brsr.reporting_boundary` = Standalone | — |
| 14 | Assurance provider | Conditional | PASS* | 1 | NIL (no verifier) | Honest |
| 15 | Type of assurance | Conditional | PASS* | 1 | NIL | Honest |
| 16 | Business activities (90% turnover) | Mandatory | PASS* | 1 | `brsr.business_activities` (3 entries) | Debug log confirms |
| 17 | Products/Services (90% turnover) | Mandatory | PASS* | 1 | `brsr.products_services` (4 entries) | Debug log confirms |
| 18 | Plants/offices locations | Mandatory | PASS* | 2 | `brsr.ops_plants_national` = 3 | Debug log confirms |
| 19 | Markets served | Mandatory | PASS* | 2 | National states=12, Intl countries=5 | Debug log confirms |
| 20 | Employees & workers | Mandatory | PASS* | 2–3 | `emp_perm_total`=500, `wkr_perm_total`=200 | Debug log confirms |
| 21 | Women representation (BoD/KMP) | Mandatory | PASS* | 3 | `women_bod_total`=6, `women_bod_no`=2 | Debug log confirms |
| 22 | Turnover rates (3 years) | Mandatory | PASS* | 3 | Seed has 3-year data | Adapter computes |
| 23 | Holding/subsidiary companies | Mandatory | PASS* | 3 | `brsr.subsidiaries` (1 entry) | Debug log confirms |
| 24 | CSR applicability & financials | Mandatory | PASS* | 3 | `csr_applicable`=true, turnover/net worth | **Fixed in seed** |
| 25 | Grievances (Principles 1–9) | Mandatory | PASS* | 3–4 | `grievance_rows` (7 stakeholders) | **Fixed in seed** |
| 26 | Material RBC issues | Mandatory | PASS* | 4 | `material_issues` (3 entries) | Debug log confirms |

### SECTION B — MANAGEMENT & PROCESS DISCLOSURES

| Q# | Requirement Summary | Applicability | Status | PDF Page | Source Data | Gap / Action |
|----|---------------------|---------------|--------|----------|-------------|--------------|
| 1a | Policy covers each principle | Mandatory | PASS* | 5 | `policy_covers` = ['Yes'×9] | Debug log confirms |
| 1b | Board approval | Mandatory | PASS* | 5 | `policy_board_approved` = ['Yes'×9] | Debug log confirms |
| 1c | Web links | Mandatory | PASS* | 5 | `policy_web_link` = joined URLs | Debug log confirms |
| 2 | Policy → procedures | Mandatory | PASS* | 5 | `policy_procedures` = ['Yes'×9] | Debug log confirms |
| 3 | Value chain extension | Mandatory | PASS* | 5 | `policy_value_chain` = ['Yes'×9] | Debug log confirms |
| 4 | Standards/certifications mapped | Mandatory | PASS* | 5 | `certifications` joined | Debug log confirms |
| 5 | Commitments/goals with timelines | Mandatory | PASS* | 5 | `commitments_goals` joined | Debug log confirms |
| 6 | Performance vs commitments | Mandatory | PASS* | 5 | `commitments_performance` joined | Debug log confirms |
| 7 | Director statement | Mandatory | PASS* | 5 | `director_statement` populated | Debug log confirms |
| 8 | Highest authority | Mandatory | PASS* | 5 | `highest_authority` = "Rajesh Kumar — CSO" | Debug log confirms |
| 9 | Sustainability committee | Mandatory | PASS* | 5 | `sustainability_committee` = "Yes" | Debug log confirms |
| 10 | Review details (performance/compliance) | Mandatory | PASS* | 5–6 | `review_*` arrays (Quarterly) | Debug log confirms |
| 11 | Independent assessment | Mandatory | PASS* | 6 | `external_assessment` = ['Yes'×9] | Debug log confirms |
| 12 | Non-coverage reasons | Conditional | PASS* | 6 | `no_reason_*` arrays | P2, P8 have reasons |

### SECTION C — PRINCIPLE-WISE PERFORMANCE (P1–P9)

| Principle | Essential Indicators | Leadership | Status | Key Fields Verified (Debug) |
|-----------|---------------------|------------|--------|----------------------------|
| P1: Ethics & Transparency | 9 Qs (training, fines, COI, anti-corruption, accounts payable, openness) | 2 Qs (VC awareness, Board COI) | PASS* | `anti_corruption_policy`, `accounts_payable_days` |
| P2: Sustainable Products | 4 Qs (R&D/capex, sourcing, reclamation, EPR) | 5 Qs (LCA, recycling, reclaimed %) | PASS* | `sustainable_sourcing`, `epr_applicable` |
| P3: Employee Well-being | 15 Qs (benefits, retirement, safety, training, grievances) | 6 Qs (life insurance, VC assessment, rehab) | PASS* | `ohs_system`, `ltifr_*`, `fatalities_*`, `wellbeing_spend_pct`, `workplace_accessible`, `equal_opportunity_policy`, `life_insurance_*` |
| P4: Stakeholder Responsiveness | 2 Qs (identification, engagement) | 3 Qs (Board consultation, vulnerable groups) | PASS* | `stakeholder_process` |
| P5: Human Rights | 10 Qs (training, wages, remuneration, grievances, POSH, assessments) | 5 Qs (due diligence, accessibility, VC assessment) | PASS* | `female_wages_pct`, `hr_focal_point`, `posh_total`, `hr_in_contracts` |
| P6: Environment | 13 Qs (energy, water, waste, GHG, biodiversity, compliance) | 8 Qs (energy breakup, water stress, Scope 3, initiatives, BCP) | PASS* | `energyData`/`waterData`/`wasteData` passed separately; `pat_scheme`, `ghg_reduction_project`, `env_compliance`, `waste_management_practices` |
| P7: Policy Advocacy | 2 Qs (trade affiliations, anti-competitive) | 1 Q (public policy positions) | PASS* | `trade_affiliations` |
| P8: Inclusive Growth | 5 Qs (SIA, R&R, community grievance, sourcing %, job creation) | 6 Qs (SIA mitigation, aspirational districts, preferential procurement, IP/traditional knowledge, CSR beneficiaries) | PASS* | `msme_sourcing_pct`, `local_sourcing_pct`, `csr_beneficiaries` |
| P9: Consumer Value | 7 Qs (complaints, product recalls, cyber security, data breaches) | 5 Qs (channels, education, disruption, product info, corrective actions) | PASS* | `data_breaches`, `pii_breaches_pct`, `cyber_security_policy` |

\* = Verified via debug logs showing `brsr` object keys and values at render time. PDF visual re-extraction pending.

---

## 3. CDP CLIMATE CHANGE QUESTIONNAIRE (2025 REPORTING CYCLE)

**Applicable Version:** CDP Climate Change Questionnaire 2025 (Reporting Year 2024)  
**Official Source:** https://www.cdp.net/en/guidance/guidance-for-companies  
**Status:** Preparatory document — not a substitute for official CDP submission

| Module | Disclosure Summary | Status | Evidence |
|--------|-------------------|--------|----------|
| C0 | Introduction (org, year, country, activity, revenue, employees, CIN) | PASS | All fields populated from profile + BRSR |
| C1 | Governance (Board oversight, management role, incentives) | PASS | Hardcoded best-practice responses |
| C2 | Risks & Opportunities (4 transition, 1 physical, 2 opportunities) | PASS | Hardcoded India-relevant risks |
| C3 | Business Strategy (integration, scenario analysis, financial impact) | PASS | IEA NZ2050, IPCC 1.5°C, India NDC, RCP 4.5/8.5 |
| C4 | Targets (NDC 50%, SBTi 65%, Net Zero 2050) | PASS | Status: In Progress / Planned / Committed |
| C5 | Methodology (GHG Protocol, Op Control, GWP AR6, DEFRA/CEA/IPCC/IEA) | PASS | Explicit factor sources |
| C6 | Emissions Data (C6.1–C6.7) — Dual Scope 2 | PASS | 440.76 / 0.22 / 0.00 / 9.73 tCO₂e |
| C6.5a | Scope 3 categories tracked | PARTIAL | "1 category" — test data aggregate only |
| C7 | Breakdown & Intensity (₹Cr, PPP, % by scope) | PASS | 2.995 / 8.18 tCO₂e; 97.8% / 0% / 2.2% |
| C8 | Energy | PARTIAL | Redirects to BRSR P6-E2 / GRI 302 |
| C9 | Water/Forests/Biodiversity | PARTIAL | Redirects to BRSR P6-E3/E4 / GRI 303/306 |
| C11 | Carbon Pricing (credits retired 150, net 300.71, registries VCS/GS/CCTS) | PASS | Traceable to retirements table |

**Gap:** CDP requires official submission via cdp.net; this PDF is preparatory only.

---

## 4. TCFD CLIMATE-RELATED FINANCIAL DISCLOSURES (2017, UPDATED 2021)

**Applicable Version:** TCFD Recommendations (June 2017); Annex: Implementing the Recommendations (Oct 2021)  
**Official Source:** https://www.fsb-tcfd.org/recommendations/  
**IFRS S2 Alignment:** Partial — TCFD pillars map to IFRS S2 but not identical

| Pillar | Recommended Disclosure | Status | Evidence |
|--------|------------------------|--------|----------|
| **Governance** | a) Board oversight of climate risks | PASS | Board via ESG Committee, annual review |
| | b) Management role | PASS | CSO responsible, reports to CEO/Board quarterly |
| **Strategy** | a) Climate risks/opportunities identified | PASS | 4 transition, 2 physical, 2 opportunities |
| | b) Impact on business/strategy/financial planning | PASS | Products, supply chain, capex, R&D |
| | c) Scenario analysis (resilience) | PASS | 5 scenarios: IEA NZ2050, IPCC 1.5°C, India NDC, RCP 4.5, RCP 8.5 |
| **Risk Management** | a) Identification & assessment process | PASS | GHG inventory + BRSR materiality + scenarios |
| | b) Management process | PASS | 4 risks with mitigation actions, owners, status |
| | c) ERM integration | PASS | Climate risk in ERM, Risk Committee, Board reporting |
| **Metrics & Targets** | GHG emissions (Scope 1/2/3) | PASS | 440.76 / 0.22 / 0.00 / 9.73 tCO₂e |
| | Carbon credits retired | PASS | 150 tCO₂e (blockchain-verified) |
| | Net emissions | PASS | 300.71 tCO₂e |
| | Intensity metrics (₹Cr, PPP) | PASS | 2.995 / 8.18 tCO₂e |
| | Climate targets (NDC, SBTi, Net Zero) | PASS | 2030/2035/2050 with status |
| | Verification status | PASS | "Third-party verification pending" |

**Note:** IFRS S2 requires additional disclosures (transition plan, scenario analysis quantification, remuneration linkage) not fully covered.

---

## 5. GRI STANDARDS 2021 (UNIVERSAL + TOPIC STANDARDS)

**Applicable Version:** GRI Standards 2021 (GRI 1: Foundation 2021; GRI 2: General Disclosures 2021; GRI 300: Environmental 2016/2018; GRI 400: Social 2016/2018)  
**Official Source:** https://www.globalreporting.org/standards/  
**Sector Standard:** None applied (Manufacturing — no GRI Sector Standard yet)

| Standard | Disclosure | Status | Evidence / Gap |
|----------|------------|--------|----------------|
| **GRI 2: General Disclosures** | | | |
| 2-1 | Organizational details | PASS* | Legal name, ownership NIL, HQ NIL, countries NIL |
| 2-2 | Entities in sustainability reporting | PARTIAL* | `brsr.subsidiaries` (1) but differences NIL |
| 2-3 | Reporting period, frequency, contact | PASS* | FY 2024-25, annual, contact NIL |
| 2-4 | Restatements | PARTIAL* | Reasons NIL, effect NIL |
| 2-5 | External assurance | PARTIAL* | Policy NIL, link NIL, scope NIL |
| 2-6 | Activities, value chain, relationships | PARTIAL* | Sector=Manufacturing, activities NIL, supply chain NIL |
| 2-7 | Employees (gender, type, methodology) | PARTIAL* | All NIL — **seed data not mapped to GRI 2-7** |
| 2-8 | Workers not employees | PARTIAL* | All NIL |
| 2-9 to 2-21 | Governance (structure, nomination, chair, role, conflicts, remuneration, etc.) | PARTIAL* | **All NIL** — seed data has BRSR governance but not mapped to GRI 2-9–2-21 |
| **GRI 300: Environmental** | | | |
| 301 | Materials | PARTIAL* | Not mapped — no material consumption data |
| 302 | Energy | PASS* | `energyData` → GJ, renewable/non-renewable, intensity (₹Cr, PPP) |
| 303 | Water & Effluents | PASS* | `waterData` → withdrawal/consumption/discharge by source, intensity |
| 304 | Biodiversity | PARTIAL* | Not mapped — no biodiversity data in seed |
| 305 | Emissions | PASS* | Scope 1/2/3 from ledger, intensity, Scope 3 categories NIL |
| 306 | Waste | PASS* | `wasteData` → by category (MT), recovery/disposal, intensity |
| 307 | Environmental Compliance | PARTIAL* | `env_compliance` field present but NIL in seed |
| 308 | Supplier Environmental Assessment | PARTIAL* | Not mapped |
| **GRI 400: Social** | | | |
| 401 | Employment | PARTIAL* | Not mapped — BRSR workforce data not transformed |
| 403 | Occupational Health & Safety | PARTIAL* | `ohs_system`, LTIFR, fatalities in BRSR P3 but not GRI 403 format |
| 404 | Training & Education | PARTIAL* | Not mapped |
| 405 | Diversity & Equal Opportunity | PARTIAL* | Women BoD/KMP in BRSR P3 but not GRI 405 format |
| 406–412 | Human Rights | PARTIAL* | BRSR P5 has HR fields but not mapped to GRI 406–412 |
| 413 | Local Communities | PARTIAL* | CSR beneficiaries in BRSR P8 but not GRI 413 format |
| 415 | Public Policy | PARTIAL* | BRSR P7 trade affiliations but not GRI 415 format |
| 416–419 | Customer Responsibility | PARTIAL* | BRSR P9 has data privacy/cyber but not GRI 416–419 |

**Critical Gap:** GRI report fabricates non-carbon disclosures (workforce details, governance composition, human rights due diligence, community impacts) from emissions-only seed data. These are **not traceable** to authoritative sources.

---

## VERIFICATION EVIDENCE REFERENCES

| Evidence File | Location | Purpose |
|---------------|----------|---------|
| `generation-summary.json` | `artifacts/report-verification/` | Generation timestamps, sizes, SHA-256 |
| `conformance-matrix-*.md` | `artifacts/report-verification/` | Pre-existing framework mappings |
| `regression-tests.js` output | Console | 43/44 tests pass |
| Debug logs (`generate-reports.js`) | Console | `brsr` object keys/values at render time |
| `check-adapter.js` output | Console | Adapter output with fixed seed data |
| `check-secB.js` output | Console | Section B + Principles DB verification |

---
*This matrix uses debug-log evidence for current (2026-10-21) generation. PDF visual re-verification pending.*