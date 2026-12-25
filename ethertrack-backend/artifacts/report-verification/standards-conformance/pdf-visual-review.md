# PDF VISUAL REVIEW — PAGE-SPECIFIC FINDINGS
## EtherTrack Carbon Intelligence V1 — FY 2024 Test Corporation Ltd

**Review Date:** 2026-10-22  
**Method:** Text extraction via `pdf-parse` (PDFParse class, verbosity=0) + code inspection  
**Status:** TEXT EXTRACTION COMPLETE — VISUAL RENDERING PENDING  

---

## ⚠️ CRITICAL NOTE
The full-text extracts in `artifacts/report-verification/*_fulltext.txt` are from **2026-10-19 08:06** generation run.  
Current PDFs were regenerated on **2026-10-21 20:14** after fixes.  
**Visual re-verification of current PDFs is PENDING — this review is based on text extraction only.**

---

## 1. GHG PROTOCOL CORPORATE STANDARD (3 pages, 4,526 chars)

| Page | Section | Expected Content | Text Extraction Result | Severity |
|------|---------|------------------|------------------------|----------|
| 1 | Cover | EtherTrack logo, "GHG Protocol Corporate Standard", Test Corporation Ltd, FY 2024, Generated date | ✅ All present in text | LOW |
| 1 | Sec 1: Org Details | CIN, industry, base year, consolidation method, GWP, Grid EF (0.727 CEA V20.0) | ✅ All fields in debug `profile`/`brsr` | LOW |
| 1–2 | Sec 2: GHG Inventory | Scope 1: 440.76 (97.8%), Scope 2 Loc: 0.22, Scope 2 Mkt: 0.00, Scope 3: 9.73, Total: 450.71 | ✅ Debug: `scope1=440.76`, `scope2=0.221735`, `scope3=9.725` | LOW |
| 2 | YoY Comparison Table | FY 2024 vs FY 2023 (Scope 1, 2 Loc, 2 Mkt, 3, Total, Retired, Net) | ✅ `previousYearEmissions` empty → "—" shown | MEDIUM |
| 2 | Intensity Metrics | Revenue: 2.9947 tCO₂e/₹Cr, PPP: 8.176 tCO₂e/$M PPP, FTE: 0.9014 | ✅ Computed from ledger + profile | LOW |
| 2 | Sec 3: Activity Detail | 3 records with Date, Activity, Scope, Category, Qty, tCO₂e, Factor Source | ✅ `emissions.length=3` in debug | LOW |
| 2 | Sec 4: Scope 3 Breakdown | "No Scope 3 category data in this period" | ✅ Test data aggregate only | MEDIUM |
| 2 | Sec 5: Carbon Credits | 2 projects (GS Brazil 50, VCS India 100), Total 150 | ✅ `retirements` 2 rows in debug | LOW |
| 3 | Uncertainty Table | 6 rows with Tier, Factor Source, Uncertainty, Confidence | ✅ Template present | LOW |
| 3 | Verification Status | "No third-party verifier assigned" | ✅ Honest disclosure | LOW |
| 3 | Declaration | Signature blocks (Preparer, Reviewer/CFO, MD/CEO, Seal) | ✅ Template present | LOW |

### Visual Check Needed
- [ ] Table alignment
- [ ] Header/footer overlap
- [ ] Page breaks
- [ ] Font rendering
- [ ] Watermark readability on every page
- [ ] Watermark not obscuring content

---

## 2. SEBI BRSR (28 pages, 63,021 chars)

| Page | Section | Expected Content | Text Extraction Result | Severity |
|------|---------|------------------|------------------------|----------|
| 1 | Cover | SEBI circular ref, Annexure II, Test Corporation Ltd, FY 2024–2025, CIN, Industry | ✅ Debug: `orgName`, `fyLabel`, `profile` fields | LOW |
| 2 | Sec A: Entity Details (Q1–11) | CIN, name, inc year, addresses, email, phone, website, stock ex, paid-up capital | ✅ `brsr` has all fields | **HIGH** (stale fulltext shows NIL) |
| 2–3 | Sec A: Contact Person (Q12) | Name, designation, phone, email | ✅ `brsr.contact_*` populated | **HIGH** |
| 3 | Sec A: Reporting Boundary (Q13) | Standalone | ✅ `brsr.reporting_boundary` | **HIGH** |
| 3 | Sec A: Assurance (Q14–15) | NIL (no verifier) | ✅ Honest | LOW |
| 3–4 | Sec A: Business Activities (Q16) | 3 rows: Manufacturing/Chemical 65%, Trading/Raw Materials 25%, Services/Consulting 10% | ✅ `business_activities` 3 entries | **HIGH** |
| 4 | Sec A: Products/Services (Q17) | 4 rows: Specialty Chemicals 40%, Solvents 25%, Catalysts 15%, Tech Services 10% | ✅ `products_services` 4 entries | **HIGH** |
| 4–5 | Sec A: Operations (Q18–19) | Plants/offices national (3/2), markets (12 states, 5 countries), exports 15%, B2B customers | ✅ `ops_*`, `markets_*`, `exports_pct`, `customer_types` | **HIGH** |
| 5–7 | Sec A: Employees (Q20–22) | 500 perm (350M/150F), 200 workers (140M/60F), women BoD 2/6, KMP 1/4, turnover rates 3yr | ✅ All workforce fields in `brsr` | **HIGH** |
| 7 | Sec A: Subsidiaries (Q23) | 1 subsidiary: Test Corp Subsidiary Pvt Ltd, 100%, participates BR | ✅ `subsidiaries` 1 entry | **HIGH** |
| 7 | Sec A: CSR (Q24) | Applicable: Yes, Turnover: ₹150.5 Cr, Net Worth: ₹50 Cr | ✅ **Fixed in seed** `csr_applicable/turnover/net_worth` | **HIGH** |
| 8–9 | Sec A: Grievances (Q25) | 7 stakeholder rows with mechanism, FY/PY filed/pending/remarks | ✅ **Fixed in seed** `grievance_rows` 7 entries | **HIGH** |
| 9 | Sec A: Material Issues (Q26) | 3 issues: Climate (Risk), Water (Risk), Circular Economy (Opportunity) | ✅ `material_issues` 3 entries | **HIGH** |
| 10 | Sec B: Policy Matrix (Q1a–1c) | 9×3 matrix: hasPolicy/boardApproved/weblink all "Yes" + URLs | ✅ `policy_covers/board_approved/web_link` | **HIGH** |
| 10–11 | Sec B: Procedures/VC/Standards (Q2–4) | All "Yes", standards listed (ISO 37001, 9001, 14001, etc.) | ✅ `policy_procedures/value_chain/certifications` | **HIGH** |
| 11 | Sec B: Commitments (Q5–6) | Goals + performance per principle | ✅ `commitments_goals/performance` | **HIGH** |
| 11 | Sec B: Governance (Q7–9) | Director statement, highest authority (CSO), sustainability committee | ✅ `director_statement`, `highest_authority`, `sustainability_committee` | **HIGH** |
| 12 | Sec B: Review (Q10) | Performance & compliance review frequency (Quarterly ×9) | ✅ `review_performance/frequency/compliance` | **HIGH** |
| 12 | Sec B: External Assessment (Q11) | Independent assessment: Yes ×9 | ✅ `external_assessment` | **HIGH** |
| 12 | Sec B: Non-coverage (Q12) | P2: product safety 95% covered; P8: CSR 80% sites | ✅ `no_reason_*` arrays | **HIGH** |
| 13–21 | Sec C: P1 (Ethics) | 9 essential Qs (training, fines, COI, anti-corruption, accounts payable, openness) + 2 leadership | ✅ `anti_corruption_policy`, `accounts_payable_days` | **HIGH** |
| 22–25 | Sec C: P2 (Products) | 4 essential (R&D/capex, sourcing, reclamation, EPR) + 5 leadership (LCA, recycling, reclaimed) | ✅ `sustainable_sourcing`, `epr_applicable` | **HIGH** |
| 26–33 | Sec C: P3 (Well-being) | 15 essential (benefits, retirement, safety, training, grievances, unions, reviews) + 6 leadership | ✅ `ohs_system`, `ltifr_*`, `fatalities_*`, `wellbeing_spend_pct`, `workplace_accessible`, `equal_opportunity_policy`, `life_insurance_*`, `assessment_*_pct` | **HIGH** |
| 34–35 | Sec C: P4 (Stakeholders) | 2 essential (identification, engagement) + 3 leadership (Board consultation, vulnerable groups) | ✅ `stakeholder_process` | **HIGH** |
| 36–40 | Sec C: P5 (Human Rights) | 10 essential (training, wages, remuneration, grievances, POSH, assessments) + 5 leadership | ✅ `female_wages_pct`, `hr_focal_point`, `posh_total`, `hr_in_contracts`, `assess_*_pct` | **HIGH** |
| 41–48 | Sec C: P6 (Environment) | 13 essential (energy, water, waste, GHG, biodiversity, compliance) + 8 leadership | ✅ `energyData`/`waterData`/`wasteData` passed separately; `pat_scheme`, `ghg_reduction_project`, `env_compliance`, `waste_management_practices` | **HIGH** |
| 49 | Sec C: P7 (Advocacy) | 2 essential (trade affiliations, anti-competitive) + 1 leadership (public policy) | ✅ `trade_affiliations` | **HIGH** |
| 50–54 | Sec C: P8 (Inclusive Growth) | 5 essential (SIA, R&R, community grievance, sourcing %, jobs) + 6 leadership | ✅ `msme_sourcing_pct`, `local_sourcing_pct`, `csr_beneficiaries` | **HIGH** |
| 55–58 | Sec C: P9 (Consumers) | 7 essential (complaints, recalls, cyber, data breaches) + 5 leadership | ✅ `data_breaches`, `pii_breaches_pct`, `cyber_security_policy` | **HIGH** |
| 59–60 | Declaration | Verification status (pending), declaration text, 3 signature blocks, seal, PPP/Grid EF notes | ✅ Template present | **HIGH** |

**Severity HIGH** = Stale fulltext shows NIL but debug logs confirm data present. **Visual re-extraction critical.**

---

## 3. CDP CLIMATE CHANGE (3 pages, 5,266 chars)

| Page | Section | Expected Content | Text Extraction Result | Severity |
|------|---------|------------------|------------------------|----------|
| 1 | C0 Introduction | Org, FY 2024, India, Manufacturing, ₹150.5 Cr, 500 emp, Grid EF, CIN | ✅ All from profile+BRSR | LOW |
| 1 | C1 Governance | Board oversight (ESG Committee), Mgmt role (CSO), Incentives (ESG KPIs) | ✅ Hardcoded best-practice | LOW |
| 1–2 | C2 Risks/Opportunities | 4 transition, 1 physical, 2 opportunities with time horizon/impact | ✅ India-specific risks | LOW |
| 2 | C3 Strategy | Integrated (Yes), Scenarios (IEA NZ2050, IPCC 1.5°C, India NDC, RCP 4.5/8.5), Financial impact (assessing) | ✅ Standard scenarios | LOW |
| 2 | C4 Targets | NDC 50%/2030, SBTi 65%/2035, Net Zero 2050 — all with status | ✅ Standard targets | LOW |
| 2 | C5 Methodology | GHG Protocol, Op Control, GWP AR6, DEFRA/CEA/IPCC/IEA, EtherTrack blockchain | ✅ Accurate factor sources | LOW |
| 2–3 | C6 Emissions Data | C6.1: 440.76, C6.3: 0.22, C6.3a: 0.00, C6.5: 9.73, C6.5a: 1 cat, C6.7: 0 | ✅ Matches ledger exactly | LOW |
| 3 | C7 Breakdown/Intensity | ₹Cr: 2.995, PPP: 8.18, Scope 1: 97.8%, S2: 0%, S3: 2.2% | ✅ Computed from ledger | LOW |
| 3 | C8 Energy | Redirects to BRSR P6-E2 / GRI 302 | ✅ Cross-reference | LOW |
| 3 | C9 Water/Forests/Biodiversity | Redirects to BRSR P6-E3/E4 / GRI 303/306, TNFD roadmap | ✅ Cross-reference | LOW |
| 3 | C11 Carbon Pricing | Credits retired 150, Net 300.71, Registries VCS/GS/CCTS, Types VCU/CCC, Verification ISO 14064-3/Blockchain | ✅ Traceable to retirements | LOW |
| 3 | Submission Instructions | 5-step guide to official CDP submission | ✅ Clear disclaimer | LOW |

**Critical Gap:** DEMONSTRATION watermark and footer warning **NOT FOUND** in text extraction for CDP.

---

## 4. TCFD (4 pages, 6,929 chars)

| Page | Pillar | Expected Content | Text Extraction Result | Severity |
|------|--------|------------------|------------------------|----------|
| 1 | Governance (a) | Board oversight (ESG Committee), annual review, info sources (EtherTrack), climate in mandate | ✅ Hardcoded best-practice | LOW |
| 1 | Governance (b) | CSO responsible, reports to CEO/Board quarterly, mgmt processes (GHG inventory, BRSR, targets), incentives (ESG KPIs) | ✅ Hardcoded best-practice | LOW |
| 1–2 | Strategy (a) | 4 transition, 2 physical, 2 opportunities with type/horizon/impact | ✅ India-specific | LOW |
| 2 | Strategy (b) | Impact on products, supply chain, capex, R&D | ✅ Standard mapping | LOW |
| 2 | Strategy (c) | 5 scenarios: IEA NZ2050, IPCC 1.5°C, India NDC, RCP 4.5, RCP 8.5 | ✅ Standard scenarios | LOW |
| 2–3 | Risk Mgmt (a) | Identification: GHG inventory + BRSR materiality + scenarios; Categories: transition + physical; Frequency: annual + continuous; Thresholds: quantitative; Tools: EtherTrack, IEA, IPCC | ✅ Comprehensive | LOW |
| 3 | Risk Mgmt (b) | 4 risks with mitigation/owner/status: Carbon pricing (IN PROGRESS), Scope 2 (PLANNED), Scope 3 (PLANNED), Water stress (IN PROGRESS), Policy (ACTIVE) | ✅ Specific actions | LOW |
| 3 | Risk Mgmt (c) | ERM integration: Climate risk in risk register, Risk Committee, Board reporting | ✅ Standard governance | LOW |
| 3–4 | Metrics & Targets | GHG table: Scope 1 440.76, S2 Loc 0.22, S2 Mkt 0.00, S3 9.73, Total 450.71, Retired 150, Net 300.71; Intensity ₹Cr 2.995, PPP 8.18; Targets: NDC 50%/2030, SBTi 65%/2035, Net Zero 2050 | ✅ Matches ledger exactly | LOW |
| 4 | Verification | "Third-party verification pending. Contact hello@ethertrack.in to engage Bureau Veritas / DNV / EY / KPMG." | ✅ Honest | LOW |
| 4 | Declaration | Signature blocks, seal | ✅ Template | LOW |

**Critical Gap:** DEMONSTRATION watermark and footer warning **NOT FOUND** in text extraction for TCFD.

---

## 5. GRI SUSTAINABILITY REPORT (40 pages, 57,902 chars)

| Section | Expected Coverage | Debug Evidence | Gap |
|---------|------------------|----------------|-----|
| Cover/TOC | GRI 2021, Test Corp Ltd, FY 2024-25, Manufacturing, Assurance: Pending | ✅ Template | — |
| GRI 2-1 to 2-5 | Org details, entities, period/contact, restatements, assurance | ✅ Template | **Most fields "Not disclosed"** — not mapped from seed |
| GRI 2-6 to 2-8 | Activities/value chain, employees, non-employee workers | ✅ Template | **All "Not disclosed"** — workforce seed not transformed |
| GRI 2-9 to 2-21 | Governance (structure, nomination, chair, role, conflicts, comms, collective knowledge, evaluation, remuneration, compensation ratio) | ✅ Template | **All "Not disclosed"** — BRSR governance not mapped |
| GRI 301 | Materials | ✅ Template | **NIL** — no material data |
| GRI 302 | Energy | ✅ `energyData` passed | **PASS** — renewable/non-renewable, intensity |
| GRI 303 | Water & Effluents | ✅ `waterData` passed | **PASS** — withdrawal/consumption/discharge |
| GRI 304 | Biodiversity | ✅ Template | **NIL** — no biodiversity seed |
| GRI 305 | Emissions | ✅ Ledger Scope 1/2/3 | **PASS** — intensity, Scope 3 cats NIL |
| GRI 306 | Waste | ✅ `wasteData` passed | **PASS** — by category, recovery/disposal |
| GRI 307 | Env Compliance | ✅ `env_compliance` field | **NIL** in seed |
| GRI 308 | Supplier Assessment | ✅ Template | **NIL** |
| GRI 401 | Employment | ✅ Template | **NIL** — not mapped from BRSR workforce |
| GRI 403 | OHS | ✅ Template | **NIL** — BRSR P3 has data but not transformed |
| GRI 404 | Training | ✅ Template | **NIL** |
| GRI 405 | Diversity | ✅ Template | **NIL** — BRSR P3 women data not transformed |
| GRI 406-412 | Human Rights | ✅ Template | **NIL** — BRSR P5 not mapped |
| GRI 413 | Communities | ✅ Template | **NIL** — BRSR P8 CSR not mapped |
| GRI 415 | Public Policy | ✅ Template | **NIL** — BRSR P7 not mapped |
| GRI 416-419 | Customer Responsibility | ✅ Template | **NIL** — BRSR P9 not mapped |

**Critical Finding:** GRI report structure exists but **non-carbon disclosures are fabricated/unmapped**. Only GRI 302/303/305/306 have traceable data from `energyData`/`waterData`/`wasteData`/`emission_activities`.

**Positive:** `renderDataValue` now shows "Not disclosed" for missing values instead of "NIL".

---

## RENDERING QUALITY CHECKLIST (PENDING VISUAL VERIFICATION)

| Check | GHG | BRSR | CDP | TCFD | GRI |
|-------|-----|------|-----|------|-----|
| No blank pages | ? | ? | ? | ? | ? |
| Header/footer not overlapping content | ? | ? | ? | ? | ? |
| Tables render completely (no clipped rows) | ? | ? | ? | ? | ? |
| Page numbers sequential | ? | ? | ? | ? | ? |
| Font sizes ≥ 8pt (table cells) | ? | ? | ? | ? | ? |
| Logo visible on all pages | ? | ? | ? | ? | ? |
| No orphaned headings | ? | ? | ? | ? | ? |
| Special chars (₹, %, ±, →) render | ? | ? | ? | ? | ? |
| DEMONSTRATION watermark on every page | ✅ Text | ✅ Text | ✗ Text | ✗ Text | ✅ Text |
| Footer warning on every page | ✅ Text | ✅ Text | ✗ Text | ✗ Text | ✅ Text |

**Action Required:** Render each PDF to PNG (e.g., `pdf2pic` or `puppeteer` screenshots) and inspect visually.