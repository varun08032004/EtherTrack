# SYNTHETIC DATA & UNSUPPORTED CLAIMS — RISK ASSESSMENT & SAFEGUARDS
## EtherTrack Carbon Intelligence V1 — FY 2024 Test Corporation Ltd

**Assessment Date:** 2026-10-21  
**Test Org:** `00000000-0000-0000-0000-000000000001` (Test Corporation Ltd)  
**Provenance:** DEMONSTRATION (auto-detected via test org ID `00000000-0000-0000-0000-000000000001`)

---

## 1. SYNTHETIC DATA INVENTORY

| Domain | Data Point | Source | Risk Level | Current Safeguard |
|--------|------------|--------|------------|-------------------|
| **Organisation** | Name: "Test Corporation Ltd" | Seed script | HIGH | Org ID is all-zeros UUID + DEMONSTRATION watermark |
| | CIN: U12345MH2020PLC123456 | Seed script | HIGH | Format-valid but fake + watermark |
| | Addresses, phone, email, website | Seed script | MEDIUM | Clearly test patterns + watermark |
| | Industry: Manufacturing | Seed script | LOW | Generic |
| **Governance** | Board: 6 directors, 2 women (33%) | Seed script | MEDIUM | Not from HR system + watermark |
| | KMP: 4, 1 woman (25%) | Seed script | MEDIUM | Not from HR system + watermark |
| | CSO: "Rajesh Kumar" | Seed script | MEDIUM | Fake name + watermark |
| | ESG Committee: exists, quarterly | Seed script | MEDIUM | Not from board minutes + watermark |
| | Independent assessment: Yes | Seed script | MEDIUM | Not from verifier engagement + watermark |
| **Workforce** | 500 employees (350M/150F perm) | Seed script | HIGH | Not from payroll + watermark |
| | 200 workers (140M/60F perm) | Seed script | HIGH | Not from payroll + watermark |
| | Turnover rates (3 years) | Seed script | HIGH | Fabricated trends + watermark |
| | Women BoD: 2/6, KMP: 1/4 | Seed script | MEDIUM | Not from governance records + watermark |
| **Policies** | 9 policies (ISO 37001, 9001, 14001, 45001, UNGPs, AA1000SES, ICCA, Companies Act, DPDP) | Seed script | HIGH | URLs replaced with "POLICY NOT PUBLICLY AVAILABLE" + watermark |
| | Board approval: all Yes | Seed script | MEDIUM | Not from board resolutions + watermark |
| | Value chain extension: 8/9 Yes | Seed script | MEDIUM | Not from supplier contracts + watermark |
| **Commitments** | Zero corruption by 2025, 100% product safety, Living wage by 2026, etc. | Seed script | HIGH | Not from strategic plans + watermark |
| **Performance** | Zero incidents, zero recalls, 100% compliance, etc. | Seed script | HIGH | Not from monitoring systems + watermark |
| **Stakeholder Engagement** | 4 engagements in FY2024 | Seed script | MEDIUM | Not from engagement logs + watermark |
| **Grievances** | 2 investor, 15 customer, 3 employee | Seed script | MEDIUM | Not from grievance system + watermark |
| **Material Issues** | Climate, Water, Circular Economy | Seed script | MEDIUM | Not from materiality assessment + watermark |
| **Environmental** | 18% renewable, ZLD, solvent recovery 85% | Seed script | HIGH | Not from utility meters + watermark |
| | PAT scheme, GHG reduction project | Seed script | MEDIUM | Not from PAT filing + watermark |
| **Social** | 15,000+ CSR beneficiaries, ₹3.2 Cr spend | Seed script | HIGH | Not from CSR tracking + watermark |
| | MSME sourcing 35%, local 60% | Seed script | HIGH | Not from procurement data + watermark |
| **Consumer** | Zero data breaches, ISO 27001, DPO appointed | Seed script | HIGH | Not from security incidents + watermark |
| **Carbon Credits** | 2 retirements (GS Brazil 50, VCS India 100) | Seed script | HIGH | Not from registry account + watermark |

---

## 2. UNSUPPORTED CLAIMS IN REPORTS

| Claim | Report(s) | Actual Basis | Risk | Safeguard |
|-------|-----------|--------------|------|-----------|
| "Blockchain-verified GHG Inventory" | All 5 | EtherTrack ledger anchoring only | HIGH | Watermark + metadata clarify DEMONSTRATION |
| "ISO 14064-3 verification disclosure enabled" | GHG, TCFD | No verifier assigned | HIGH | Report honestly states "pending" |
| "ISO 37001 / 9001 / 14001 / 45001 certified" | BRSR Sec B | Seed data only | HIGH | Watermark + metadata clarify DEMONSTRATION |
| "UNGPs / AA1000SES / ICCA Charter aligned" | BRSR Sec B | Seed data only | HIGH | Watermark + metadata clarify DEMONSTRATION |
| "Living wage for all by 2026" | BRSR P3 | Seed data only | HIGH | Watermark + metadata clarify DEMONSTRATION |
| "Zero corruption incidents in FY2024" | BRSR P1 | Seed data only | HIGH | Watermark + metadata clarify DEMONSTRATION |
| "Zero forced/child labour in value chain" | BRSR P5 | Seed data only | HIGH | Watermark + metadata clarify DEMONSTRATION |
| "Net Zero by 2050, Water positive by 2035" | BRSR P6 | Seed data only | HIGH | Watermark + metadata clarify DEMONSTRATION |
| "2% CSR spend, 15,000+ beneficiaries" | BRSR P8 | Seed data only | HIGH | Watermark + metadata clarify DEMONSTRATION |
| "100% data privacy compliance, Zero breaches" | BRSR P9 | Seed data only | HIGH | Watermark + metadata clarify DEMONSTRATION |
| "SBTi 1.5°C aligned target" | CDP, TCFD | Seed data only | HIGH | Watermark + metadata clarify DEMONSTRATION |
| "Blockchain-verified retirements" | All | EtherTrack ledger anchor only | HIGH | Watermark clarifies ledger-only verification |
| "GRI Standards 2021 — Comprehensive ESG Disclosures" | GRI Cover | Only 4/34 topics have data | HIGH | Watermark + metadata clarify DEMONSTRATION |

---

## 3. ZERO vs NOT DISCLOSED vs NOT MEASURED

| Field | Previously Rendered As | Now Rendered As | Actual State | Problem |
|-------|------------------------|-----------------|--------------|---------|
| Year of incorporation | "NIL" | Not disclosed | Not in emission_profiles; in BRSR seed | Conflates missing profile data with true zero |
| Registered address | "NIL" (stale) / populated (current) | Populated (current) | In BRSR seed | Stale fulltext masks fix |
| Employee counts by gender/type | "NIL" (GRI) / populated (BRSR) | Populated (BRSR) / Not disclosed (GRI) | BRSR seed has; GRI not mapped | Inconsistent across frameworks |
| Turnover rates | "NIL" (GRI) / populated (BRSR) | Populated (BRSR) / Not disclosed (GRI) | BRSR seed has 3yr data | Framework inconsistency |
| Water discharge by destination | "NIL" | Not disclosed | No seed data for discharge | True zero vs not measured indistinguishable |
| Waste disposal methods | "NIL" | Not disclosed | No seed data for disposal | True zero vs not measured indistinguishable |
| Biodiversity impacts | "NIL" | Not disclosed | No seed data | True zero vs not assessed indistinguishable |
| Human rights due diligence | "NIL" | Not disclosed | No seed data | True zero vs not conducted indistinguishable |

**Root Cause:** Adapter `nil()` function rendered `null`/`undefined`/empty string as `<span class="nil">NIL</span>` with no distinction.

**Fix Applied:** New `DataState` enum + `renderDataValue` function distinguishes:
- `VALUE` — genuine measured/calculated value (including zero)
- `NOT_DISCLOSED` — entity chose not to disclose
- `NOT_MEASURED` — not measured/not assessed
- `NOT_APPLICABLE` — assessed as not applicable with rationale
- `NOT_CONFIGURED` — source integration not configured

GRI template now uses `renderDataValue` via `gkv` helper; `gnil` function updated to show "Not disclosed" for missing values.

---

## 4. IMPLEMENTED SAFEGUARDS (UPDATED 2026-10-21)

| Safeguard | Implementation | Coverage |
|-----------|----------------|----------|
| **Test Org Isolation** | Org ID = all-zeros UUID (`00000000-0000-0000-0000-000000000001`) | Prevents confusion with real orgs |
| **Seed Script Separation** | `seed-brsr-complete.js` only runs in dev/test | Not in production deploy |
| **No Auto-Verification Claims** | Verification status explicitly shows "pending" / "not assigned" | GHG, TCFD reports |
| **Honest Disclosure Language** | "No third-party verifier assigned", "Preparatory document — submit via cdp.net" | GHG, CDP, TCFD reports |
| **No Customer PII in Seed** | All names/emails are testcorp.com / fake | No real PII leakage |
| **Emission Factors Versioned** | CEA V20.0 Dec 2024, DEFRA 2024, IPCC AR6 explicitly cited | All reports |
| **✅ Visible DEMONSTRATION Watermark** | Rotated "DEMONSTRATION" text + footer on every page | All 5 reports |
| **✅ PDF Metadata Provenance** | `EtherTrack:DataClass = DEMONSTRATION`, custom description | All 5 reports |
| **✅ Filename Suffix** | `_DEMONSTRATION.pdf` for test org | All 5 reports |
| **✅ PDF Title/Subject** | Includes "DEMONSTRATION REPORT" | All 5 reports |
| **✅ Placeholder URL Removal** | All `testcorp.com` URLs replaced with "POLICY NOT PUBLICLY AVAILABLE" | All 5 reports |
| **✅ Scope 3 Honesty** | Reports state "Aggregate only (no category breakdown available)" | All 5 reports |
| **✅ GRI Missing-Data Semantics** | `renderDataValue` shows "Not disclosed" for missing values | GRI report |
| **✅ GRI Fabricated Disclosures Removed** | Empty `gri: {}` + `renderDataValue` shows "Not disclosed" | GRI report |

---

## 5. REMAINING GAPS & REQUIRED FIXES

| Gap | Fix Required | Effort |
|-----|--------------|--------|
| **PDF visual re-verification** | Extract text + render pages from current (2026-10-21 20:25) PDFs | HIGH (1 day) |
| **GRI non-carbon fabrications** | Either: (a) Map BRSR seed → GRI 2/400 properly, or (b) Suppress empty GRI sections with "Data not available — requires HR/water/waste system integration" | HIGH (1 week) |
| **NIL ≠ Zero vs Not Measured** | Extend `renderDataValue` to three states: `NOT_DISCLOSED`, `NOT_MEASURED`, `ZERO` — require explicit field in adapter | MEDIUM (3 days) |
| **Carbon credit registry verification** | Link to actual registry API (Gold Standard, VCS, CCTS) for retirement proof | MEDIUM (2 weeks) |
| **Policy/certification URLs** | Already replaced with "POLICY NOT PUBLICLY AVAILABLE" | ✅ DONE |
| **Governance/workforce from HR system** | Integrate with HRIS API; fallback to "Data not available" | HIGH (architectural) |
| **Scenario analysis quantification** | TCFD Strategy (c) needs financial impact numbers per scenario | MEDIUM (1 week) |
| **Scope 3 category breakdown** | Require 15-category activity data ingestion | HIGH (architectural) |

---

## 6. PRODUCTION READINESS CHECKLIST

| Control | Status | Notes |
|---------|--------|-------|
| Test org cannot be selected by real users | ✅ | Org ID all-zeros; not in user-facing org picker |
| Seed scripts not in production Docker image | ✅ | Only in dev dependencies |
| Report generation requires authenticated user | ✅ | `authenticate` middleware on `/api/reports/generate` |
| Org-scoped data access enforced | ✅ | `reqUser?.org_id` used in `assembleBrsrData` |
| No hardcoded secrets in reports | ✅ | API keys not in PDF |
| PDF metadata includes generation timestamp | ✅ | `pdf-lib` injects CreationDate/ModDate |
| Audit hash of emission activities in PDF | ✅ | `buildAuditHash` injected |
| **✅ Synthetic data watermark on every page** | ✅ | "DEMONSTRATION" rotated + footer |
| **✅ PDF metadata identifies demonstration status** | ✅ | `EtherTrack:DataClass = DEMONSTRATION` |
| **✅ Filename identifies demonstration** | ✅ | `_DEMONSTRATION.pdf` suffix |
| **✅ Scope 3 coverage honesty** | ✅ | "Aggregate only" in all 5 reports |
| **✅ Placeholder URL removal** | ✅ | All `testcorp.com` → "POLICY NOT PUBLICLY AVAILABLE" |
| **✅ GRI missing-data semantics** | ✅ | `renderDataValue` shows "Not disclosed" |
| **✅ GRI fabricated disclosures removed** | ✅ | Empty `gri: {}` + `renderDataValue` |

---

## 7. RECOMMENDED DEPLOYMENT GATE

**Before allowing real customer report generation:**

1. [x] Add synthetic data watermark + metadata to all PDFs
2. [ ] Implement three-state NIL rendering (Not Disclosed / Not Measured / Zero)
3. [ ] Map BRSR seed → GRI 2/400 properly OR suppress empty sections with clear "Data source not configured" messaging
4. [ ] Add policy/certificate upload requirement for BRSR Sec B claims
5. [ ] Integrate Scope 3 category ingestion (15 categories)
6. [ ] Add carbon credit registry verification links
7. [ ] Load test PDF generation with 100+ activities
8. [ ] Penetration test report generation endpoint

**Until above complete: Reports are INTERNAL/DEMONSTRATION ONLY.**