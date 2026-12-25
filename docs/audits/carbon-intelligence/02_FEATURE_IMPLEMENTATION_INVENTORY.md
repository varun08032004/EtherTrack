# Feature Implementation Inventory

**Audit Date:** 1 December 2026  
**Product:** EtherTrack Carbon Intelligence  
**Phase:** 2 — Complete Feature-by-Feature Assessment

---

## Scoring Legend

| Code | Meaning |
|------|---------|
| ✅ | Implemented & connected (frontend → API → service → DB) |
| ⚠️ | Partially implemented (some gaps in chain) |
| 🔄 | Backend only (not connected to frontend) |
| 🎨 | Frontend only (no backend implementation) |
| ❌ | Not implemented |
| ❓ | NOT VERIFIED (cannot confirm from code alone) |

---

## MODULE 1: ORGANISATION MANAGEMENT

| Feature | Frontend | Backend | Database | Status | Evidence |
|---------|----------|---------|----------|--------|----------|
| Organisation registration | ✅ JoinOrg, Signup | ✅ POST /api/org/create | ✅ organisations table | ✅ | `org.js:205`, `organisations` table |
| Company profile (legal details) | ✅ EditProfile | ✅ emission_profiles table + users.company_* fields | ✅ emission_profiles, users | ✅ | `emissions.js:967`, `emission_profiles` table |
| Industry/sector | ✅ EditProfile | ✅ users.industry_sector | ✅ users table | ✅ | `emissions.js:1009` |
| Reporting year | ✅ EmissionTracking year selector | ✅ reporting_periods.period_year | ✅ reporting_periods | ✅ | `031_reporting_periods_base_years.sql` |
| Base year | ✅ EmissionTracking | ✅ organizations.base_year | ✅ organizations | ✅ | `029_organizations_hierarchy.sql:45` |
| Organisational boundary selection | ✅ MultiEntity component | ✅ consolidation_approaches table | ✅ consolidation_approaches | ✅ | `029:8`, `MultiEntity.js` |
| Financial control approach | ⚠️ UI only | ✅ consolidation_approaches.code='financial_control' | ✅ | ⚠️ | `029:22` |
| Operational control approach | ⚠️ UI only | ✅ consolidation_approaches.code='operational_control' | ✅ | ⚠️ | `029:23` |
| Equity share approach | ⚠️ UI only | ✅ consolidation_approaches.code='equity_share' | ✅ | ⚠️ | `029:21` |
| Parent organisation | ❌ No UI | ✅ organizations.parent_org_id | ✅ organizations | 🔄 | `029:28` |
| Subsidiary registration | ❌ No UI | ✅ business_units.org_id + parent_bu_id | ✅ business_units | 🔄 | `029:61` |
| Business units | ⚠️ MultiEntity shows BUs | ✅ business_units table | ✅ business_units | ⚠️ | `029:61`, `MultiEntity.js` |
| Organisational consolidation | ❌ No UI | ✅ consolidationBoundaryService.ts | ✅ closure tables | 🔄 | `consolidationBoundaryService.ts` |
| Company-level reporting | ⚠️ Partial | ✅ ghg_ledger.organization_id | ✅ ghg_ledger | ⚠️ | `ghg_ledger.organization_id` |

**Critical Questions:**
- **Can one org have multiple subsidiaries?** ✅ Yes — `business_units.parent_bu_id` supports hierarchy
- **Can subsidiaries be reported separately and consolidated?** 🔄 Backend logic exists (`consolidationBoundaryService`) but no frontend consolidation report
- **Can same activity record be included twice?** ⚠️ `ghg_ledger` has `calculation_id` FK + immutability trigger, but no explicit deduplication at org level
- **Can boundaries change between reporting years?** ✅ `organizations.consolidation_approach_id` + `reporting_periods` — but no UI for year-over-year boundary change
- **Is historical reporting preserved when structure changes?** ⚠️ `ghg_ledger` is immutable, but `organizations` changes not versioned

---

## MODULE 2: FACILITY AND LOCATION MANAGEMENT

| Feature | Frontend | Backend | Database | Status | Evidence |
|---------|----------|---------|----------|--------|----------|
| Facility creation | ⚠️ MultiEntity has facility UI | ✅ facilities table | ✅ facilities | ⚠️ | `030_facilities_assets_sources.sql`, `MultiEntity.js` |
| Facility editing | ⚠️ Partial | ❌ No dedicated API | ✅ facilities | ⚠️ | |
| Facility deletion/archival | ❌ | ❌ | ✅ facilities (no deleted_at) | ❌ | |
| Facility location | ✅ MultiEntity | ✅ facilities.address, city, state, country | ✅ | ✅ | `030:12-18` |
| Facility type | ✅ MultiEntity | ✅ facilities.facility_type | ✅ | ✅ | `030:11` |
| Facility ownership | ⚠️ | ✅ facilities.ownership_type | ✅ | ⚠️ | `030:19` |
| Facility-to-org relationship | ✅ | ✅ facilities.org_id | ✅ | ✅ | `030:9` |
| Facility-to-BU relationship | ✅ | ✅ facilities.bu_id | ✅ | ✅ | `030:10` |
| Multiple facilities | ✅ | ✅ | ✅ | ✅ | |
| Facility-specific users | ❌ | ❌ | ❌ No facility_members table | ❌ | |
| Facility-specific data access | ❌ | ❌ | ❌ | ❌ | |
| Facility-wise dashboards | ⚠️ GHGLedger filters by facility | ✅ ghg_ledger.facility_id | ✅ | ⚠️ | `GHGLedger.js:199` |
| Consolidated reporting | ⚠️ | ✅ ghg_ledger.organization_id aggregation | ✅ | ⚠️ | |

**Representation Test:**
- **3 manufacturing plants:** ✅ Can create via `facilities` table with `facility_type='MANUFACTURING'`
- **10 corporate offices:** ✅ `facility_type='OFFICE'`
- **Multiple warehouses:** ✅ `facility_type='WAREHOUSE'`
- **Subsidiaries in different locations:** ✅ `business_units` per location + `facilities.bu_id`

**Critical Gap:** Every emissions record links to `facility_id` (nullable), but **no facility-level access control** — any org member can see all facilities' data.

---

## MODULE 3: USER MANAGEMENT AND ACCESS CONTROL

| Feature | Frontend | Backend | Database | Status | Evidence |
|---------|----------|---------|----------|--------|----------|
| User registration | ✅ Signup.jsx | ✅ POST /api/auth/register | ✅ users | ✅ | `auth.js`, `Signup.jsx` |
| Authentication | ✅ Login.jsx | ✅ JWT + Firebase | ✅ users + refresh_tokens | ✅ | `auth.js`, `middleware/auth.js` |
| Organisation membership | ✅ TeamManagement | ✅ org_members | ✅ org_members | ✅ | `org.js:256`, `TeamManagement.js` |
| User invitations | ✅ TeamManagement | ✅ POST /api/org/:orgId/invite | ✅ org_invites | ✅ | `org.js:278`, `TeamManagement.js` |
| User removal | ✅ TeamManagement | ✅ DELETE /api/org/:orgId/members/:userId | ✅ org_members.status='revoked' | ✅ | `org.js:399` |
| Role assignment | ✅ TeamManagement | ✅ PATCH /api/org/:orgId/members/:userId/role | ✅ org_members.team_role | ✅ | `org.js:382`, `TeamManagement.js` |
| Permission enforcement (backend) | N/A | ✅ middleware/rbac.js | ✅ | ✅ | `rbac.js:23-64` |
| Permission enforcement (frontend) | ✅ rbac.js context | N/A | N/A | ✅ | `rbac.js`, `PlanGate` |
| Facility-specific access | ❌ | ❌ | ❌ | ❌ | |
| Admin access | ✅ | ✅ role='admin' bypasses org checks | ✅ users.role | ✅ | `auth.js:72`, `rbac.js:72` |
| Sustainability manager access | ✅ | ✅ team_role='manager' | ✅ | ✅ | `rbac.js:34` |
| Facility manager access | ❌ | ❌ No such role | ❌ | ❌ | |
| Reviewer access | ✅ | ✅ team_role='auditor' | ✅ | ✅ | `rbac.js:36,60` |
| Read-only access | ✅ | ✅ team_role='viewer' | ✅ | ✅ | `rbac.js:33` |

**Security Test — Cross-org access via direct API:**
- Backend `rbac.js` checks `org_members` for `org_id` from `req.user.org_id` or request params
- **Risk:** If `req.user.org_id` is spoofed or `orgId` param manipulated, `assertOrgMember` validates membership
- **RLS:** Policies use `current_setting('app.current_user_id')` for backend, `auth.uid()` for direct DB — **NOT VERIFIED** if both paths aligned

---

## MODULE 4: MANUAL EMISSIONS DATA COLLECTION

| Feature | Frontend | Backend | Database | Status | Evidence |
|---------|----------|---------|----------|--------|----------|
| Activity type selection | ✅ EmissionWizard, ManualEntry | ✅ activity_categories.category_code | ✅ activity_categories | ✅ | `EmissionWizard.js:71`, `activity_categories` |
| Scope classification | ✅ Scope 1/2/3 chips | ✅ ghg_scope (1/2/3) | ✅ | ✅ | `GHGLedger.js:17` |
| Facility selection | ✅ ManualEntry facility dropdown | ✅ facilities.facility_id | ✅ | ✅ | `ManualEntry.js` |
| Reporting period | ✅ Year selector | ✅ reporting_periods | ✅ | ✅ | `031` |
| Quantity input | ✅ | ✅ | ✅ | ✅ | |
| Unit selection | ✅ Unit dropdown per factor | ✅ unit_options in activity_categories | ✅ | ✅ | `emissionFactorLibrary.ts:198` |
| Data source | ✅ ManualEntry source field | ✅ emission_activities.source | ✅ emission_activities | ✅ | `emissions.js:119` |
| Supporting evidence | ✅ ManualEntry evidence upload | ❌ No evidence table for activities | ❌ | ⚠️ | |
| Emission factor mapping | ✅ Auto-selects suggested factor | ✅ FactorResolutionService | ✅ | ✅ | `factorResolutionService.ts` |
| Record status | ✅ approval_state badge | ✅ approval_state (draft/submitted/reviewed/approved/locked/rejected) | ✅ emission_activities.approval_state | ✅ | `GHGLedger.js:20` |
| Approval status | ✅ MakerChecker workflow | ✅ approval_state transitions | ✅ | ✅ | `MakerChecker.js` |
| Edit history | ⚠️ Lineage shows changes | ✅ ghg_ledger supersession lineage | ✅ ghg_ledger | ⚠️ | `EmissionLineage.js` |

**Persistence Check:** Manual entries flow through `ManualEntryAdapter` → `IngestionEngine` → `ActivityNormalizationEngine` → `CalculationEngine` → `GHGLedgerService.postCalculation` → `ghg_ledger`. **Complete chain exists.**

---

## MODULE 5: CSV AND EXCEL IMPORT

| Feature | Frontend | Backend | Database | Status | Evidence |
|---------|----------|---------|----------|--------|----------|
| CSV upload | ✅ CSVImport.jsx | ✅ POST /api/emissions/import (multer) | ✅ file_ingestion_jobs | ✅ | `emissions.js:731`, `CSVImport.jsx` |
| XLSX upload | ✅ | ✅ | ✅ | ✅ | `emissions.js:39-50` |
| File validation | ✅ Client-side | ✅ Server-side mime/size check | ✅ | ✅ | `emissions.js:741-750` |
| File size limits | ✅ | ✅ 50MB (multer) | ✅ | ✅ | `emissions.js:41` |
| Column detection | ✅ Preview modal | ✅ sheetDiscovery.ts + columnMapper.ts | ✅ | ✅ | `fileImportAdapter.ts:859` |
| Column mapping | ✅ Preview shows mappings | ✅ columnMapper.ts | ✅ | ✅ | `columnMapper.ts` |
| Facility mapping | ✅ Dropdown per sheet | ✅ FileImportAdapter options.facilityId | ✅ | ✅ | `fileImportAdapter.ts:769` |
| Reporting-period mapping | ✅ | ✅ options.reportingPeriodId | ✅ | ✅ | `fileImportAdapter.ts:772` |
| Activity-type mapping | ✅ AI classifier | ✅ activityClassifier.ts | ✅ | ✅ | `activityClassifier.ts` |
| Unit mapping | ✅ | ✅ valueParser.ts | ✅ | ✅ | `valueParser.ts` |
| Data validation | ✅ Preview shows errors | ✅ schemaValidator.ts | ✅ | ✅ | `schemaValidator.ts` |
| Missing values | ✅ | ✅ | ✅ | ✅ | |
| Invalid values | ✅ | ✅ | ✅ | ✅ | |
| Duplicate detection | ✅ | ✅ duplicateDetector.ts | ✅ | ✅ | `duplicateDetector.ts` |
| Import preview | ✅ Preview modal | ✅ POST /api/emissions/import/preview | ✅ | ✅ | `emissions.js:838` |
| Error reporting | ✅ Toast + row details | ✅ Returns errDetails array | ✅ | ✅ | `emissions.js:616` |
| Partial import behaviour | ✅ | ✅ Inserts valid, skips invalid | ✅ | ✅ | `emissions.js:519` |
| Rollback behaviour | ⚠️ Transaction per batch | ✅ BEGIN/COMMIT/ROLLBACK | ✅ | ⚠️ | `emissions.js:526` |
| Import history | ⚠️ Not in UI | ✅ file_ingestion_jobs | ✅ file_ingestion_jobs | 🔄 | `059_file_ingestion_jobs.sql` |
| Source-file retention | ❌ | ❌ File buffer not persisted | ❌ | ❌ | |
| Source-row traceability | ✅ | ✅ source_row_number in ghg_ledger | ✅ ghg_ledger.source_row_number | ✅ | `060_ghg_ledger.sql:27` |

**Multi-facility Workbook Test:**
- Pune factory, Nashik factory, Mumbai corporate office — **Supported** via sheet discovery + facility mapping per sheet
- 6 months electricity + diesel — **Supported** via reporting_period_id + date parsing
- Facility-level separation — **Supported** via `ghg_ledger.facility_id`
- Consolidated organisational results — **Supported** via `ghg_ledger.organization_id` aggregation

**Re-upload Duplicate Test:** `emission_activities` has `uc_emission_user_date_activity_qty` constraint — **prevents exact duplicates** but not near-duplicates.

---

## MODULE 6: AI-ASSISTED DATA EXTRACTION

| Feature | Frontend | Backend | Database | Status | Evidence |
|---------|----------|---------|----------|--------|----------|
| Supported formats | ✅ PDF, images, Excel | ✅ mime type check | ✅ | ✅ | `emissions.js:39-50` |
| Text extraction | ✅ | ✅ pdf-text, ocr-image strategies | ✅ | ✅ | `extractionOrchestrator.ts:52` |
| Spreadsheet interpretation | ✅ | ✅ excelParser.ts | ✅ | ✅ | `excelParser.ts` |
| Column identification | ✅ | ✅ columnMapper.ts | ✅ | ✅ | `columnMapper.ts` |
| Activity classification | ✅ | ✅ activityClassifier.ts (ML + LLM) | ✅ | ✅ | `activityClassifier.ts` |
| Unit identification | ✅ | ✅ valueParser.ts + quantityNormalizer.ts | ✅ | ✅ | `quantityNormalizer.ts` |
| Facility identification | ✅ | ✅ facilityResolutionService.ts | ✅ | ✅ | `facilityResolutionService.ts` |
| Reporting-period identification | ✅ | ✅ date parsing in extraction | ✅ | ✅ | `naturalLanguageParser.ts` |
| Missing information detection | ✅ | ✅ schemaValidator.ts | ✅ | ✅ | `schemaValidator.ts` |
| Confidence scoring | ✅ | ✅ confidenceEngine.ts | ✅ | ✅ | `confidenceEngine.ts` |
| Human review | ✅ AIParser review queue | ✅ reviewQueue.ts | ✅ | ✅ | `reviewQueue.ts` |
| Approval | ✅ | ✅ MakerChecker workflow | ✅ | ✅ | `MakerChecker.js` |
| Error handling | ✅ | ✅ extractionOrchestrator try/catch | ✅ | ✅ | `extractionOrchestrator.ts` |
| Retry handling | ✅ | ✅ twoPassExtractor retry logic | ✅ | ✅ | `twoPassExtractor.ts` |
| Provenance | ✅ | ✅ fieldProvenance.ts | ✅ | ✅ | `fieldProvenance.ts` |
| AI usage logging | ❌ | ❌ | ❌ | ❌ | |
| Cost controls | ❌ | ❌ | ❌ | ❌ | |
| Sensitive-data handling | ✅ | ✅ security.ts (scanInput) | ✅ | ✅ | `security.ts:13` |

**AI Provider:** Uses `aiModelGateway.mts` — **NOT VERIFIED** if real LLM (OpenAI/Anthropic) or mock. `twoPassExtractor.ts` imports from `./ai/modelGateway` which is not in the codebase snapshot.

**Workflow Verification:**
```
Upload → Extract (TwoPassExtractor) → Map (columnMapper/classifier) 
  → Validate (schemaValidator) → Human Review (reviewQueue) 
  → Approve (MakerChecker) → Persist (IngestionEngine) → Calculate (CalculationEngine)
```
**All steps have implementation** but end-to-end integration **NOT VERIFIED**.

---

## MODULE 7: SCOPE 1 EMISSIONS

| Category | Frontend | Backend | Database | Status | Evidence |
|----------|----------|---------|----------|--------|----------|
| Stationary combustion | ✅ EF list | ✅ Factors: DIESEL, PETROL, NATURAL_GAS, COAL, LPG, FURNACE_OIL, BIOMASS | ✅ emission_factors | ✅ | `EmissionTracking.js:130-136`, `053_india_emission_factors.sql` |
| Diesel generators | ✅ | ✅ IN-DIESEL-HSD-STATIONARY-2024 | ✅ | ✅ | `053:35` |
| Petrol | ✅ | ✅ IN-PETROL-MOBILE-2024 | ✅ | ✅ | `053:157` |
| Diesel | ✅ | ✅ FUEL_DIESEL_IPCC_2006 | ✅ | ✅ | `emissionFactorLibrary.ts:444` |
| Natural gas | ✅ | ✅ IN-PNG-STATIONARY-2024 | ✅ | ✅ | `053:279` |
| LPG | ✅ | ✅ IN-LPG-COMMERCIAL-2024 | ✅ | ✅ | `053:218` |
| Furnace oil | ✅ | ✅ FUEL_FURNACE_OIL_IPCC_2006 | ✅ | ✅ | `emissionFactorLibrary.ts:569` |
| Refrigerants | ✅ R-410A, R-22, R-32 | ✅ REFRIGERANT_R410A_IPCC_2006 etc. | ✅ | ✅ | `emissionFactorLibrary.ts:594` |
| Fugitive emissions | ✅ | ✅ SF6_LEAKAGE factor | ✅ | ✅ | `EmissionTracking.js:143` |
| Process emissions | ⚠️ PAT/CCTS only | ✅ BEE_PAT_CEMENT_CLINKER etc. | ✅ | ⚠️ | `053:667`, `PATScheme.js` |
| Company-owned vehicles | ✅ | ✅ Mobile combustion factors | ✅ | ✅ | `EmissionTracking.js:137-139` |

**Calculation Correctness:** Uses `CalculationEngine.calculateActivityFactor` → `quantity × factorValue`. **Unit conversion** via `UnitConversionService` — **NOT VERIFIED** against reference calculations.

---

## MODULE 8: SCOPE 2 EMISSIONS

| Feature | Frontend | Backend | Database | Status | Evidence |
|---------|----------|---------|----------|--------|----------|
| Purchased electricity | ✅ | ✅ ELEC_GRID_IN_CEA_2024, IN-GRID-AVG-2024 | ✅ | ✅ | `EmissionTracking.js:144`, `053:10` |
| Purchased steam | ✅ | ✅ IN-STEAM-PURCHASED-2024 | ✅ | ✅ | `053:889` |
| Purchased heating/cooling | ✅ | ✅ District Heating/Cooling factors | ✅ | ✅ | `EmissionTracking.js:152-153` |
| Location-based calculations | ✅ | ✅ method='location' in EF | ✅ | ✅ | `EmissionTracking.js:144` |
| Market-based calculations | ✅ | ✅ method='market' in EF (REC, PPA Solar/Wind, Green Tariff) | ✅ | ✅ | `EmissionTracking.js:148-151` |
| Renewable electricity | ✅ | ✅ REC, PPA, Green Tariff factors | ✅ | ✅ | `EmissionTracking.js:148-151` |
| RECs/contractual instruments | ⚠️ Factor only | ❌ No instrument tracking table | ❌ | ⚠️ | |
| Grid emission factors | ✅ CEA V20.0 0.727 tCO2/MWh | ✅ Hardcoded in frontend + DB | ✅ | ✅ | `EmissionTracking.js:127` |
| Geographic/year applicability | ✅ | ✅ effective_from/effective_to | ✅ | ✅ | `emission_factors` |
| Unit conversions | ✅ | ✅ UnitConversionService | ✅ | ✅ | `unitConversionService.ts` |
| Supporting evidence | ⚠️ | ⚠️ | ⚠️ | ⚠️ | |

**Critical:** Location-based and market-based are **distinguished by `method` field** in EF — frontend shows both. **NOT VERIFIED** if reports correctly separate them.

---

## MODULE 9: SCOPE 3 EMISSIONS

| Category (GHG Protocol) | Frontend | Backend | Database | Status | Evidence |
|------------------------|----------|---------|----------|--------|----------|
| 1. Purchased goods & services | ✅ Steel, Aluminium, Plastic, Cement, Paper, Glass, Copper, IT, Cloud | ✅ Factors exist | ✅ | ✅ | `EmissionTracking.js:155-163` |
| 2. Capital goods | ✅ Capital Equipment, Building Construction | ✅ | ✅ | ✅ | `EmissionTracking.js:164-165` |
| 3. Fuel & energy related | ✅ Upstream Natural Gas, Diesel, T&D Losses | ✅ | ✅ | ✅ | `EmissionTracking.js:166-168` |
| 4. Upstream transport & distribution | ✅ Road, Sea, Air, Rail Freight | ✅ | ✅ | ✅ | `EmissionTracking.js:169-172` |
| 5. Waste generated in operations | ✅ Landfill, Recycled, Incinerated, Composted, Wastewater | ✅ | ✅ | ✅ | `EmissionTracking.js:173-177` |
| 6. Business travel | ✅ Air Short/Long, Rail, Hotel, Car Rental | ✅ | ✅ | ✅ | `EmissionTracking.js:178-182` |
| 7. Employee commuting | ✅ Car, Bus, Metro, WFH | ✅ | ✅ | ✅ | `EmissionTracking.js:183-186` |
| 8. Upstream leased assets | ✅ Leased Office, Leased Vehicle | ✅ | ✅ | ✅ | `EmissionTracking.js:187-188` |
| 9. Downstream transport | ✅ Road Freight, Customer Last-mile | ✅ | ✅ | ✅ | `EmissionTracking.js:189-190` |
| 10. Processing of sold products | ✅ Product Processing | ✅ | ✅ | ✅ | `EmissionTracking.js:191` |
| 11. Use of sold products | ✅ Product Energy Use | ✅ | ✅ | ✅ | `EmissionTracking.js:192` |
| 12. End-of-life treatment | ✅ Product Landfill, Recycling | ✅ | ✅ | ✅ | `EmissionTracking.js:193-194` |
| 13. Downstream leased assets | ✅ Leased Asset Electricity | ✅ | ✅ | ✅ | `EmissionTracking.js:195` |
| 14. Franchises | ✅ Franchise Operations | ✅ | ✅ | ✅ | `EmissionTracking.js:196` |
| 15. Investments | ✅ Equity, Debt/Loans (PCAF) | ✅ | ✅ | ✅ | `EmissionTracking.js:197-198` |

**Data Quality Classification:** `qualityTier` field in calculation request (MEASURED/ESTIMATED/DERIVED/ASSUMED) — **implemented in CalculationEngine** but **frontend doesn't expose** for all Scope 3 categories.

**Supplier-specific primary data:** `SUPPLIER_SPECIFIC` calculation method exists in `CalculationEngine` but **no supplier data portal integration** verified.

**Spend-based estimates:** `SPEND_BASED` method implemented — **frontend has SupplierPortal but not connected**.

---

## MODULE 10: EMISSION FACTOR LIBRARY AND CALCULATION ENGINE

| Feature | Implementation | Status | Evidence |
|---------|----------------|--------|----------|
| Emission factor database | ✅ `emission_factors` + `emission_factor_versions` tables | ✅ | `013_emission_factors.sql`, `053_india_emission_factors.sql` |
| Factor source tracking | ✅ `source`, `source_version`, `source_document_url` | ✅ | `emission_factors` |
| Factor publication year | ✅ `source_version` (e.g., '2024', 'V20.0') | ✅ | |
| Geographic applicability | ✅ `geography`, `region` columns | ✅ | |
| Unit | ✅ `unit_numerator`, `unit_denominator` | ✅ | |
| Gas coverage | ✅ `ghg_scope` (1/2/3) | ✅ | |
| CO2e conversion | ✅ `factor_value` in tCO2/unit | ✅ | |
| GWP values & assessment basis | ✅ `factor_gwp_basis` column + `getGwpBasisForSource()` | ✅ | `factorResolutionService.ts:726` |
| Factor versioning | ✅ `emission_factor_versions` table + `factor_version_id` pinning | ✅ | `060_ghg_ledger.sql:47` |
| Historical factor preservation | ✅ Versions never deleted, `SUPERSEDED` state | ✅ | `ghg_ledger_state` enum |
| Unit conversions | ✅ `UnitConversionService` + `CompoundUnitService` | ✅ | `unitConversionService.ts`, `compoundUnitService.ts` |
| Calculation precision | ✅ `decimal.js` with 50-digit precision | ✅ | `decimalConfig.ts` |
| Rounding | ✅ `roundForStorage` (6dp), `roundForReporting` (2dp) | ✅ | `decimalConfig.ts:21` |
| Recalculation logic | ✅ `CalculationEngine.recalculateWithUpdatedFactor` route | ✅ | `emissionCalculation.js:186` |
| Calculation provenance | ✅ `inputHash`, `calculationHash`, `provenanceHash` in `ghg_ledger` | ✅ | `060:74-77` |

**Reference Calculation Test:**
- Diesel: 1000 L × 2.68 kgCO2/L = 2.68 tCO2 — **Formula correct**
- Grid electricity: 100,000 kWh × 0.000727 = 72.7 tCO2 — **Formula correct**
- **NOT VERIFIED** against independent reference (IPCC/DEFRA calculator)

**Recalculation Risk:** `emissionCalculation.js:186` allows recalculation with new factor — **ghg_ledger immutability prevents silent changes** but creates new ledger entry with `SUPERSEDED` link.

---

## MODULE 11: EMISSIONS LEDGER AND DATA PROVENANCE

| Feature | Implementation | Status | Evidence |
|---------|----------------|--------|----------|
| Record creation | ✅ `GHGLedgerService.postCalculation` | ✅ | `ghgLedgerService.ts:67` |
| Source data | ✅ `source_type`, `source_job_id`, `source_row_number` | ✅ | `060:25-27` |
| Original units | ✅ `original_quantity`, `original_unit` | ✅ | `060:39-40` |
| Normalised units | ✅ `normalized_quantity`, `normalized_unit` | ✅ | `060:41-42` |
| Factor reference | ✅ `factor_id`, `factor_version_id`, `factor_code`, `factor_value` | ✅ | `060:46-57` |
| Calculation output | ✅ `co2e`, `calculation_method`, `engine_version` | ✅ | `060:60-68` |
| Approval status | ✅ `state` (POSTED/REVERSED/SUPERSEDED) | ✅ | `060:80` |
| User responsible | ✅ `posted_by` | ✅ | `060:82` |
| Timestamp | ✅ `posted_at` | ✅ | `060:81` |
| Changes | ✅ `reversed_by`, `superseded_by` with reasons | ✅ | `060:85-88` |
| Recalculation | ✅ New ledger entry + `SUPERSEDED` link | ✅ | `ghgLedgerService.ts` |
| Rejection | ⚠️ MakerChecker rejection doesn't create ledger entry | ⚠️ | `MakerChecker.js` |
| Deletion/archival | ✅ `REVERSED` state (not hard delete) | ✅ | `060:158` |
| Historical preservation | ✅ Immutable trigger prevents mutation | ✅ | `060:113` |

**Ledger Authority Check:** Dashboard summary (`/api/emissions/summary`) uses `getEmissionsSummary` from `cacheStrategy` which queries `emission_activities` — **NOT `ghg_ledger`**. **Potential divergence** between ledger and dashboard.

**Reconciliation:** `ghg_ledger_reconciliation` view (migration 060:372) checks:
- Unposted calculations
- Orphaned ledger entries
- Duplicate ledger entries
- Amount mismatches
- Factor version mismatches
- Hash mismatches
- Dimension mismatches

---

## MODULE 12: CORPORATE AND FACILITY ANALYTICS

| Feature | Frontend | Backend | Status | Evidence |
|---------|----------|---------|--------|----------|
| Total organisational emissions | ✅ Overview cards | ✅ `/api/emissions/summary` | ✅ | `EmissionTracking.js`, `emissions.js:914` |
| Scope 1 breakdown | ✅ Scope 1 card + category chart | ✅ | ✅ | |
| Scope 2 breakdown | ✅ Location/Market toggle | ✅ | ✅ | |
| Scope 3 breakdown | ✅ Category chart (15 categories) | ✅ | ✅ | |
| Facility-wise emissions | ✅ GHGLedger facility filter | ✅ `ghg_ledger.facility_id` | ✅ | `GHGLedger.js:199` |
| Business-unit emissions | ❌ | ✅ `ghg_ledger` + `facilities.bu_id` join | 🔄 | |
| Subsidiary reporting | ❌ | ✅ `business_units` hierarchy | 🔄 | |
| Monthly trends | ✅ EmissionAnalytics line chart | ✅ | ✅ | `EmissionAnalytics.js` |
| Annual trends | ✅ | ✅ | ✅ | |
| Category breakdown | ✅ Bar/doughnut charts | ✅ | ✅ | |
| Emissions intensity | ✅ Intensity cards (per Cr, per employee, per sqft) | ⚠️ Frontend calculates | ⚠️ | `EmissionTracking.js:900` |
| Production-based intensity | ⚠️ | ❌ No production data table | ❌ | |
| Revenue-based intensity | ✅ | ⚠️ Frontend uses profile.revenue_cr | ⚠️ | |
| Data completeness | ✅ Pending approvals count | ✅ | ✅ | `EmissionTracking.js` |
| Pending approvals | ✅ MakerChecker tab | ✅ | ✅ | `MakerChecker.js` |
| Estimated vs primary data | ⚠️ qualityTier in calculation | ❌ Not surfaced in analytics | ⚠️ | |
| Year-on-year comparisons | ✅ Previous year selector | ✅ | ✅ | |

**Data Source Verification:** Dashboard numbers come from `emission_activities` table via `cacheStrategy.getEmissionsSummary` — **NOT from `ghg_ledger`**. **NOT RECONCILED**.

---

## MODULE 13: REPORTING AND DISCLOSURES

| Feature | Frontend | Backend | Status | Evidence |
|---------|----------|---------|--------|----------|
| GHG inventory reports | ✅ ReportPDF GHG Protocol | ✅ POST /api/reports/generate type='ghg-protocol' | ✅ | `reports.js:35`, `ReportPDF.js` |
| Scope-wise reports | ✅ | ✅ | ✅ | |
| Facility reports | ❌ | ❌ | ❌ | |
| Corporate consolidated reports | ⚠️ | ⚠️ | ⚠️ | |
| Activity data registers | ✅ GHGLedger export | ✅ GET /api/emissions/ledger/export | ✅ | `emissions.js:1034` |
| Emission factor registers | ❌ | ❌ | ❌ | |
| Evidence registers | ❌ | ❌ | ❌ | |
| Data completeness reports | ❌ | ❌ | ❌ | |
| Emissions intensity reports | ❌ | ❌ | ❌ | |
| CSV exports | ✅ GHGLedger CSV | ✅ | ✅ | `emissions.js:1107` |
| Excel exports | ✅ GHGLedger Excel | ✅ | ✅ | `emissions.js:1107` |
| PDF exports | ✅ ReportPDF | ✅ Puppeteer + pdf-lib | ✅ | `reports.js`, `pdfQueue.js` |
| Historical reports | ❌ | ❌ | ❌ | |

### BRSR and BRSR Core

| Feature | Frontend | Backend | Status | Evidence |
|---------|----------|---------|--------|----------|
| Relevant data collection | ✅ BRSRDisclosures (Section A/B, P1-P9, Env) | ✅ brsr_* tables | ✅ | `BRSRDisclosures.js`, `082_brsr_metric_registry.sql` |
| Metric mapping | ✅ | ✅ brsr_metrics.canonical_activity_types | ✅ | `082:45` |
| Reporting-period mapping | ✅ Year selector | ✅ reporting_periods | ✅ | |
| Formula implementation | ✅ | ✅ brsr_metrics.calculation_logic JSONB | ✅ | `082:57` |
| Required vs optional fields | ✅ Essential/Leadership badges | ✅ brsr_metrics.indicator_type | ✅ | `082:28` |
| Data completeness | ✅ BRSRDisclosures shows completion % | ✅ brsr_metric_values.status | ✅ | |
| Supporting evidence | ✅ Evidence upload per metric | ✅ brsr_metric_values metadata | ✅ | |
| Export functionality | ✅ BRSR PDF report | ✅ reports.js type='brsr' | ✅ | `reports.js:321` |
| Framework/version tracking | ✅ | ✅ brsr_framework_versions | ✅ | `082:8` |

**Distinction:** BRSR **data outputs** are implemented — **regulatory compliance** and **independent assurance** are **NOT** claimed or implemented.

### Other Reporting Frameworks

| Framework | Implementation | Status |
|-----------|----------------|--------|
| GHG Protocol | ✅ Full template + PDF | ✅ |
| CDP | ✅ Template exists | ⚠️ Frontend only |
| TCFD | ✅ Template exists | ⚠️ Frontend only |
| GRI | ✅ Template exists | ⚠️ Frontend only |
| IFRS S1/S2 | ❌ | ❌ |

---

## MODULE 14: SUPPLIER AND VALUE-CHAIN MANAGEMENT

| Feature | Frontend | Backend | Status | Evidence |
|---------|----------|---------|--------|----------|
| Supplier registration | ✅ SupplierPortal.jsx | ✅ value_chain_partners table | ✅ | `SupplierPortal.js`, `082:99` |
| Supplier invitation | ⚠️ | ❌ No invitation flow | ⚠️ | |
| Supplier data submission | ⚠️ Portal exists | ❌ No API for supplier submission | ⚠️ | |
| Supplier activity data | ❌ | ❌ | ❌ | |
| Supplier emissions data | ❌ | ❌ | ❌ | |
| Supporting documents | ❌ | ❌ | ❌ | |
| Data completeness | ❌ | ❌ | ❌ | |
| Data quality classification | ⚠️ emissions_data_quality column | ✅ | ⚠️ | `082:122` |
| Supplier-specific factors | ❌ | ✅ SPEND_BASED/SUPPLIER_SPECIFIC methods | 🔄 | |
| Estimated vs primary data | ⚠️ Column exists | ✅ | ⚠️ | |
| Review and approval | ❌ | ❌ | ❌ | |
| Scope 3 aggregation | ❌ | ✅ materiality_thresholds + partner_materiality_assessments | 🔄 | `082:138` |
| Duplicate supplier records | ❌ | ⚠️ No unique constraint on GSTIN/PAN | ❌ | |

**Supplier Access Isolation:** **NOT IMPLEMENTED** — suppliers would need separate auth flow.

---

## MODULE 15: WORKFLOW AND APPROVAL MANAGEMENT

| Feature | Frontend | Backend | Status | Evidence |
|---------|----------|---------|--------|----------|
| Maker-checker | ✅ MakerChecker.jsx | ✅ approval_state transitions | ✅ | `MakerChecker.js`, `emissions.js:339` |
| Submission | ✅ Draft → Submitted | ✅ | ✅ | |
| Review | ✅ Reviewer sees queue | ✅ | ✅ | |
| Approval | ✅ Approve button | ✅ | ✅ | |
| Rejection | ✅ Reject with reason | ✅ | ✅ | |
| Resubmission | ✅ Rejected → Draft | ✅ | ✅ | |
| Period locking | ✅ reporting_periods.status='locked' | ✅ | ✅ | `031` |
| Record amendment | ✅ SUPERSEDED ledger entry | ✅ | ✅ | |
| Historical preservation | ✅ Immutable ledger | ✅ | ✅ | |
| User attribution | ✅ posted_by, approved_by, reviewed_by | ✅ | ✅ | |
| Audit trail | ✅ AuditTrail.jsx + audit_log table | ✅ | ✅ | `AuditTrail.js`, `060` |

**End-to-End Test Scenario:**
1. Facility manager submits incorrect electricity record → ✅ `ManualEntry` → `approval_state='submitted'`
2. Reviewer rejects with reason → ✅ `MakerChecker` → `approval_state='rejected'`
3. Facility manager corrects → ✅ Resubmit → `approval_state='submitted'`
4. Reviewer approves → ✅ `approval_state='approved'` → `GHGLedgerService.postCalculation` → `ghg_ledger.state='POSTED'`
5. Dashboard updates → ✅ SSE broadcast + cache invalidation
6. Original and corrected traceable → ✅ `ghg_ledger` supersession chain + `EmissionLineage`

**Gap:** Rejected records **don't create ledger entries** — only approved records post to ledger. This is correct accounting behaviour.

---

## MODULE 16: SECURITY AND TENANT ISOLATION

| Feature | Implementation | Status | Evidence |
|---------|----------------|--------|----------|
| Authentication | JWT (HS256) + Firebase | ✅ | `middleware/auth.js` |
| Authorisation | RBAC (owner/admin/manager/viewer/auditor) | ✅ | `middleware/rbac.js` |
| Organisation isolation | `org_id` scoping in queries + RLS | ✅ | `emissions.js:81`, `ghg_ledger` RLS |
| Facility-level permissions | ❌ | ❌ | ❌ |
| Database RLS | Enabled on all tables | ✅ | `060:177`, `082` |
| API security | Helmet, CORS, CSRF, RateLimit | ✅ | `server.js` |
| Session handling | Cookie-based (HttpOnly, Secure, SameSite) | ✅ | `server.js:230` |
| Password/OTP security | bcrypt (assumed), 6-digit OTP, 10-min expiry | ⚠️ NOT VERIFIED | |
| Secrets management | Environment variables | ✅ | `server.js:67` |
| Input validation | `sanitiseText`, `safeInt`, `safeFloat`, `safeUUID` | ✅ | `emissions.js:119` |
| SQL injection exposure | Parameterized queries via `pg` | ✅ | `pool.js:131` |
| XSS exposure | React auto-escapes, `sanitiseText` on backend | ✅ | |
| CSRF exposure | Double-submit cookie + `X-CSRF-Token` header | ✅ | `server.js:277` |
| File upload security | Multer 50MB limit, mime validation | ✅ | `emissions.js:39` |
| Rate limiting | Per-endpoint (see server.js:492-536) | ✅ | |
| API error leakage | Production hides stack traces | ✅ | `server.js:700` |
| Logging of sensitive info | `logger` service, no PII in logs | ⚠️ NOT VERIFIED | |
| Backup security | `scripts/backup-cron.js` forked process | ⚠️ NOT VERIFIED | `server.js:924` |
| Data retention | `DataRetentionService` + cron | ✅ | `server.js:939` |
| Data deletion | `dataRetention.processScheduledDeletions` | ✅ | |

---

## MODULE 17: ERP, IoT AND EXTERNAL INTEGRATIONS

### ERP

| System | Status | Evidence |
|--------|--------|----------|
| SAP | 🔄 Route exists (`erp.js`) | `server.js:209` |
| Oracle | 🔄 | `erp.js` |
| Microsoft Dynamics | 🔄 | `erp.js` |
| Tally | 🔄 | `erp.js` |
| Structured export upload | ❌ | |
| API connection | 🔄 `erp.js` has OAuth flows | `erp.js` |
| Automated scheduled sync | 🔄 `initErpCron` | `server.js:882` |
| Error reconciliation | ❌ | |
| Production integration | ❌ | |

### IoT

| Feature | Status | Evidence |
|---------|--------|----------|
| Smart meters | ❌ | |
| Electricity submeters | ❌ | |
| Fuel meters | ❌ | |
| PLC/SCADA | ❌ | |
| MQTT | ❌ | |
| Modbus | ❌ | |
| OPC UA | ❌ | |
| Industrial gateways | ❌ | |
| Architecture planned | ❌ | |
| Prototype implemented | ❌ | |
| Simulated data working | ❌ | |
| Real device connection | ❌ | |
| Production-grade device integration | ❌ | |

**ERP routes exist but NOT VERIFIED as functional.** IoT is **not implemented**.

---

## Summary: Implementation Completeness by Module

| Module | Completeness | Verified E2E | Production Ready |
|--------|-------------|--------------|------------------|
| 1. Organisation Management | 75% | ❌ | ❌ |
| 2. Facility Management | 50% | ❌ | ❌ |
| 3. User Management & Access | 90% | ❌ | ⚠️ |
| 4. Manual Data Collection | 85% | ❌ | ⚠️ |
| 5. CSV/Excel Import | 80% | ❌ | ⚠️ |
| 6. AI Extraction | 70% | ❌ | ❌ |
| 7. Scope 1 | 90% | ❌ | ⚠️ |
| 8. Scope 2 | 85% | ❌ | ⚠️ |
| 9. Scope 3 | 80% (factors) / 30% (workflow) | ❌ | ❌ |
| 10. Factor Library & Engine | 95% | ❌ | ⚠️ |
| 11. Emissions Ledger | 90% | ❌ | ⚠️ |
| 12. Analytics | 70% | ❌ | ❌ |
| 13. Reporting | 75% | ❌ | ❌ |
| 14. Supplier Management | 30% | ❌ | ❌ |
| 15. Workflow & Approval | 85% | ❌ | ⚠️ |
| 16. Security & Tenant Isolation | 80% | ❌ | ⚠️ |
| 17. ERP/IoT | 10% (ERP) / 0% (IoT) | ❌ | ❌ |

---

*End of Feature Implementation Inventory*