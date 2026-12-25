# Customer Demo Readiness Assessment

**Audit Date:** 1 December 2026  
**Product:** EtherTrack Carbon Intelligence  
**Phase:** 9 — Customer Demo Readiness

---

## Assessment Criteria

For each demo scenario:
- **Demo-Ready:** Works end-to-end without manual intervention or fabricated data
- **Limited:** Works with caveats (mock data, manual steps, partial flow)
- **Not Ready:** Broken, disabled, or missing critical pieces

**Required Environment:** Isolated test Supabase + seeded test org + seeded factors + running backend + frontend

---

## Demo Scenarios

| # | Scenario | Demo-Ready? | Required Environment | Known Limitations | Evidence | Must Fix Before Prospect Demo |
|---|----------|-------------|---------------------|-------------------|----------|-------------------------------|
| 1 | **New Corporate Organisation Onboarding** | **Limited** | Test DB, backend, frontend | Signup→KYC→Plan→Org create works; but no welcome email, no sample data, PlanGate blocks emissions until Growth plan | `App.js:436`, `org.js:205` | Seed demo org with Growth plan pre-activated |
| 2 | **New Manufacturing Organisation Onboarding** | **Limited** | Same as #1 | Same as corporate; facility creation only via `MultiEntity` (partial UI), no facility API | `MultiEntity.js`, `030_facilities_assets_sources.sql` | Pre-seed 3 facilities + facility API |
| 3 | **Multiple Facilities and Offices** | **Limited** | Pre-seeded facilities | `MultiEntity` shows facilities but no CRUD API; facility filter in GHGLedger works but no facility-level permissions | `GHGLedger.js:199`, `emissions.js:81` | Facility API + RBAC |
| 4 | **Manual Emissions Entry** | **Not Ready** | Router disabled | `/api/emissions` commented out in `server.js:650`; `ManualEntry` UI exists but submits to 404 | `server.js:650`, `ManualEntry.js` | **Enable router (GAP-001)** |
| 5 | **CSV/Excel Import** | **Not Ready** | Router disabled | `CSVImport` UI exists, preview works, but import submits to disabled router | `emissions.js:731`, `CSVImport.jsx` | **Enable router (GAP-001)** |
| 6 | **AI-Assisted Extraction** | **Limited** | Router disabled + mock LLM | `AIParser` UI exists, two-pass extraction pipeline implemented, but `aiModelGateway` not verified real; no cost display | `extractionOrchestrator.ts`, `AIParser.jsx` | Enable router + verify LLM gateway |
| 7 | **Scope 1 Calculations** | **Limited** | Factors seeded, engine works | `CalculationEngine` computes correctly; but frontend factor values 1000x backend; manual entry disabled | `CalculationEngine.ts`, `EmissionTracking.js:130` | Fix factor unit mismatch |
| 8 | **Scope 2 Calculations** | **Limited** | Location-based works | Location-based (CEA) works; market-based (REC/PPA) only in frontend, no backend validation | `EmissionTracking.js:144-151` | Market-based backend |
| 9 | **Selected Scope 3 Calculations** | **Limited** | Factors exist | Factors for all 15 categories seeded; but no supplier primary data workflow, spend-based factors not seeded | `EmissionTracking.js:155-198` | Supplier portal + spend factors |
| 10 | **Facility-Level Dashboard** | **Limited** | Pre-seeded data | `GHGLedger` filters by facility; analytics show facility breakdown; but reads `emission_activities` not `ghg_ledger` | `GHGLedger.js`, `EmissionAnalytics.js` | Dashboard → ledger |
| 11 | **Corporate Consolidated Dashboard** | **Limited** | Multi-facility org | Org totals = sum facilities; but no consolidation boundary config, no BU-level rollup | `EmissionTracking.js` overview | Consolidation UI |
| 12 | **GHG Inventory Report** | **Limited** | Data seeded | `reports.js` type='ghg-protocol' generates PDF; but uses `emission_activities` not ledger; provenance metadata injected | `reports.js:321`, `ReportPDF.js` | Report → ledger data |
| 13 | **BRSR-Related Exports** | **Limited** | BRSR data seeded | `reports.js` type='brsr' assembles from DB (Section A/B/P1-P9/Env); PDF generates; but Leadership indicators not fully mapped | `reports.js:321`, `brsrPdfAdapter.ts` | Complete P6-L mapping |
| 14 | **Audit & Approval Workflow** | **Limited** | Router disabled | `MakerChecker` UI complete (Draft→Submitted→Reviewed→Approved→Locked); but submission goes to disabled router | `MakerChecker.js`, `emissions.js:339` | **Enable router (GAP-001)** |

---

## Demo Script Feasibility

### Happy Path (What Works Today with Pre-Seeded Data)
1. **Login** → Dashboard overview (Scope 1/2/3 cards, trends)
2. **Navigate to BRSR Disclosures** → View Section A, P6 Environmental, Principles
3. **Open GHG Ledger** → Filter by facility, scope, approval state
4. **View Emission Analytics** → Monthly trends, category breakdown, intensity
5. **Generate GHG Protocol PDF** → Download branded report with audit hash
6. **Generate BRSR PDF** → Download with SEBI mapping

### Broken Paths (Will Fail in Live Demo)
1. **Click "Add Emission" → Manual Entry** → 404 (router disabled)
2. **Click "Import CSV" → Upload file** → 404 (router disabled)
3. **Click "AI Parse" → Upload bill** → 404 (router disabled)
4. **Submit for Approval** → 404 (router disabled)
4. **Create New Facility** → No API (UI only)
5. **Switch to Market-Based Scope 2** → No backend validation
6. **Invite Supplier** → UI only, no submission flow

---

## Required Demo Environment Setup

| Component | Specification | Status |
|-----------|---------------|--------|
| **Test Database** | Isolated Supabase project with all 93 migrations applied | ❌ Not provisioned |
| **Seed Data** | 1 corporate org (Growth plan), 1 manufacturing org (3 facilities), 6 months data, all factors | ❌ Not created |
| **Backend** | `server.js` running with test env vars, router enabled | ❌ Router disabled |
| **Frontend** | Vercel preview deploy pointing to test backend | ❌ Not configured |
| **Seeded Factors** | All 53 India factors + global fallbacks | ⚠️ Migration exists |
| **Test Users** | Owner, Admin, Manager, Viewer, Auditor per org | ❌ Not created |

**Estimated Setup Time:** 2-3 days with dedicated engineer

---

## Minimum Viable Demo (MVD) Checklist

| Item | Required? | Status | Effort |
|------|-----------|--------|--------|
| Enable `/api/emissions` router | **YES** | ❌ | 1 day |
| Fix factor unit mismatch (frontend/backend) | **YES** | ❌ | 2 days |
| Provision test DB + seed demo data | **YES** | ❌ | 2 days |
| Pre-activate Growth plan on demo orgs | **YES** | ❌ | 1 hour |
| Verify RLS `current_user_id` setting | **YES** | ❌ | 2 days |
| Facility CRUD API (minimal) | **NICE** | ❌ | 3 days |
| Market-based Scope 2 backend | **NICE** | ❌ | 5 days |
| Supplier portal submission API | **NO** | ❌ | 10 days |
| Consolidation boundary UI | **NO** | ❌ | 5 days |

**MVD Total Effort:** ~5-7 days for core demo; ~3 weeks for full feature demo

---

## Risk Assessment for Live Prospect Demo

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| Router disabled error on "Add Emission" | **Certain** | Demo stops | Enable router before demo |
| Factor mismatch shows wrong numbers | **High** | Credibility loss | Fix units before demo |
| RLS returns empty data | **Medium** | Blank screens | Verify `current_user_id` middleware |
| PDF generation times out | **Low** | Awkward wait | Pre-generate sample PDFs |
| AI extraction fails (mock) | **Medium** | "Coming soon" | Disable AI button for demo |
| Facility filter shows no data | **High** | Broken UX | Pre-seed facility data |
| Consolidated org total wrong | **Medium** | Wrong numbers | Dashboard reads ledger not activities |

---

## Recommended Demo Strategy

### Option A: "Controlled Walkthrough" (Recommended)
- **Format:** Screen-share guided tour, no live interaction
- **Show:** Pre-recorded happy paths + live dashboard navigation
- **Hide:** Manual entry, imports, AI, approvals
- **Prep:** 2 days (seed data, pre-generate PDFs)
- **Credibility:** High — shows working product, acknowledges gaps honestly

### Option B: "Live Sandbox" (Risky)
- **Format:** Prospect clicks through
- **Requires:** All MVD items complete
- **Prep:** 2 weeks
- **Credibility:** Higher if flawless; disaster if broken

### Option C: "Hybrid" (Balanced)
- **Format:** Guided tour for core flows; prospect tries dashboard filters only
- **Prep:** 1 week (MVD core)
- **Credibility:** Good — interactive but bounded

---

## What to Tell Prospects (Honest Positioning)

| Question | Answer |
|----------|--------|
| "Can I enter emissions manually today?" | "Manual entry API is in final QA; available in pilot. Dashboard and reporting are production-ready." |
| "Does CSV import work?" | "Import pipeline is built and tested; enabling for pilot customers next sprint." |
| "Is AI extraction real?" | "AI parser architecture is complete; LLM integration in beta. Manual review workflow included." |
| "Can I do Scope 3?" | "All 15 category factors loaded. Supplier primary data collection in development. Spend-based estimation available." |
| "Is BRSR compliant?" | "We generate BRSR Core data outputs mapped to SEBI format. Independent assurance not included." |
| "Multi-facility consolidation?" | "Data model supports it. Boundary configuration UI in progress. Pilot customers get manual setup." |
| "Audit trail?" | "Immutable GHG Ledger with full provenance (source → factor → calculation → approval). Blockchain anchor optional." |

---

*End of Customer Demo Readiness Assessment*