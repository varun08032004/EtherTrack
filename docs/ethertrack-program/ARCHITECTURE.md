# EtherTrack Emissions Platform — System Architecture

**Version**: 1.0
**Phase**: 1 Complete — Domain Model Designed
**Date**: 2026-08-24

---

## Architectural Principles

1. **Single Source of Truth** — One canonical calculation engine (ADR-001)
2. **Deterministic Calculations** — Same inputs → same outputs forever (ADR-013)
3. **Historical Reproducibility** — Point-in-time factor resolution mandatory (ADR-002)
4. **Provenance Everywhere** — Full traceability from report to source evidence
5. **No Fake Compliance** — Documented alignment only (ADR-014)
6. **Phase Gates** — No advancement without evidence (ADR-015)

---

## High-Level Architecture

```
ETHERTRACK EMISSIONS PLATFORM

Ingestion Layer → Validation & Norm. → Calculation Engine → Aggregation Engine
       │                 │                 │                 │
       ▼                 ▼                 ▼                 ▼
┌──────────────────────────────────────────────────────────────────────┐
│                    CANONICAL DOMAIN MODEL                            │
│  Organizations → Business Units → Facilities → Assets → Sources     │
│  Reporting Periods, Base Years, Quality Tiers, Evidence             │
└──────────────────────────────────────────────────────────────────────┘
       │                 │                 │                 │
       ▼                 ▼                 ▼                 ▼
┌──────────────┐  ┌──────────────┐  ┌──────────────┐  ┌──────────────┐
│   Emission   │  │  Factor      │  │  Methodology │  │  Evidence    │
│   Factor     │  │  Registry    │  │  Registry    │  │  Store       │
│   Registry   │  │  (Versioned) │  │  (Versioned) │  │  (IPFS/DB)   │
└──────────────┘  └──────────────┘  └──────────────┘  └──────────────┘
       │                 │                 │                 │
       └─────────────────┼─────────────────┼─────────────────┘
                         ▼
              ┌────────────────────────┐
              │     GHG LEDGER         │
              │  (Immutable Calculated │
              │   Emissions +         │
              │   Provenance)          │
              └────────────────────────┘
                         │
          ┌──────────────┼──────────────┐
          ▼              ▼              ▼
  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐
  │  Reporting   │  │  Analytics   │  │  Verification│
  │  Engine      │  │  Engine      │  │  Workflow    │
  └──────────────┘ └──────────────┘ └──────────────┘
```

---

## Component Architecture

### 1. Ingestion Layer (Phase 5)

| Pathway | Current State | Target State |
|---------|---------------|--------------|
| Manual Entry | Client preview → Server verify (hardcoded) | Preview via API → Canonical engine |
| AI Parser | Client extraction → Parent EF map | Extracted data → Canonical engine |
| CSV Import | Client validation → Hardcoded verify | Validated rows → Canonical engine |
| Calculation API | Uses EmissionFactorLibrary | Canonical engine (hardened) |
| Bulk Calculation API | Uses EmissionFactorLibrary | Canonical engine (hardened) |
| Report Generation | Client-supplied data | Recalculate from ledger |

**Key Interface**: `POST /api/emissions/calculate` — single canonical endpoint

### 2. Validation & Normalization (Phase 3, 6)

**Unit Normalization Engine** (Phase 3):
- Base SI units for all factors (tCO2 per base unit)
- Explicit conversion layer (kWh<->MWh, kg<->tonne, L<->m3)
- Reject invalid conversions (energy<->mass without physics)
- Versioned conversion rules

**Data Validation** (Phase 6):
- Range checks per activity type
- Duplicate detection (fingerprint-based)
- MoM anomaly detection (300% threshold)
- Quality tier assignment (MEASURED/ESTIMATED/DERIVED/ASSUMED)

### 3. Canonical Calculation Engine (Phase 4)

**Interface**:
```typescript
interface CalculationEngine {
  calculate(input: CalculationInput): Promise<CalculationResult>;
}

interface CalculationInput {
  activityData: ActivityData;
  factorVersion: FactorVersion;
  methodologyVersion: MethodologyVersion;
  conversionRules: ConversionRules;
  gwpConfiguration: GWPConfig;
  allocationRules: AllocationRules;
  boundaryConfig: BoundaryConfig;
}

interface CalculationResult {
  calculationId: UUID;
  co2: Decimal;
  ch4: Decimal;
  n2o: Decimal;
  otherGhgs: Decimal;
  co2e: Decimal;
  uncertainty: UncertaintyResult;
  provenance: CalculationProvenance;
  gasBreakdown: GasBreakdown[];
}
```

**Precision**: `decimal.js` (18 decimal places) — no JavaScript `number`
**Determinism**: Same inputs → bit-identical outputs

### 4. Emission Factor Registry (Phase 2)

**Tables**: `emission_factors`, `emission_factor_versions`

**FactorResolutionService**:
- Point-in-time lookup mandatory
- Accepts `calculation_date` or `factor_version_id`
- Reads `emission_factor_versions` for historical calculations
- Caches with version stamps

**Authoritative Sources**:
- CEA V20.0+ (annual grid factors)
- IPCC 2006/2019
- DEFRA 2022/2024
- BEE PAT sectoral
- EXIOBASE/EEIO for spend-based

### 5. Methodology Registry (Existing + Phase 2)

**Tables**: `methodology_templates`, `activity_categories`, `methodology_versions`

**Supported Methodologies**:
- GHG Protocol Corporate (2015)
- GHG Protocol Scope 2 Guidance (2015)
- GHG Protocol Scope 3 Standard
- ISO 14064-1:2018
- ISO 14064-2
- ISO 14067
- BRSR Core (SEBI)
- PAT (BEE)
- CCTS (BEE)

### 6. Aggregation Engine (Phase 7+)

**Hierarchy Traversal**:
- Organization → Business Unit → Facility → Asset → Source
- Consolidation approaches: equity_share, financial_control, operational_control
- Closure tables for efficient ancestor/descendant queries

**Base Year Management**:
- Recalculation triggers: structural (>5%), methodology change, factor version (>1%)
- Full audit trail in `base_year_recalculations`
- Structural change tracking in `structural_changes`

### 7. GHG Ledger (Phase 13)

**Immutable Calculation Records**:
- Every calculation = one ledger entry
- Pinned: factor version, methodology version, engine version
- Gas breakdown: CO2, CH4, N2O, other
- Uncertainty propagated
- Allocation details for shared sources
- Verification status

**Adjustments/Restatements**:
- Tracked adjustments (not mutations)
- Recalculation workflow
- Full audit trail

### 8. Reporting Engine (Phase 15)

**Structured Data → Renderers**:
```
GHG Ledger (structured JSON)
    │
    ├── PDF Renderer (Puppeteer)
    ├── Excel Renderer (exceljs)
    ├── CSV Renderer
    └── API Renderer (JSON)
```

**Report Structure** (GHG Protocol aligned):
```json
{
  "organizational_boundary": {...},
  "operational_boundary": {...},
  "methodology_version": "GHGP-2015",
  "reporting_period": "2024-04-01/2025-03-31",
  "base_year": 2023,
  "scope1": {"total": 1234.5, "by_facility": {...}, "by_source": {...}},
  "scope2_location": {...},
  "scope2_market": {"instruments": [...], "residual_mix": {...}},
  "scope3": {"by_category": {...}, "methodology": {...}},
  "uncertainty": {"central": 1500, "ci95": [1400, 1600], "contributors": [...]},
  "exclusions": [...],
  "evidence_references": [...]
}
```

**Renderers**:
- GHG Protocol Corporate Standard
- BRSR Core (SEBI Annexure II)
- CDP Climate Change
- TCFD
- ISO 14064-1
- GRI 305

### 9. Analytics Engine (Phase 20)

**Capabilities**:
- Intensity metrics (revenue, FTE, area, PPP-adjusted)
- Facility benchmarking (internal + industry)
- Business unit benchmarking
- Trend analysis (MoM, YoY)
- Emission hotspots (Pareto)
- Marginal abatement cost curves (Phase 20)
- Scenario comparison (Phase 19)

### 10. Verification Workflow (Phase 17)

**ISO 14064-3 Aligned**:
1. Strategic Review → Risk Assessment → Verification Plan
2. Detailed Testing → Sampling → Evidence Requests → Findings
3. Nonconformities → Corrective Actions → Management Responses
4. Verification Conclusion → Opinion (unqualified/qualified/adverse)
5. Workpapers → Structured evidence package

**Assurance Levels**: Limited | Reasonable

---

## Data Flow

### Calculation Flow (Happy Path)

```
1. Activity Data Ingested
   │
   ▼
2. Validation & Normalization
   - Range checks
   - Unit conversion (kWh → MWh, etc.)
   - Quality tier assignment
   - Duplicate/anomaly detection
   │
   ▼
3. Factor Resolution
   - FactorResolutionService.resolve(code, date)
   - Reads emission_factor_versions for historical
   - Returns pinned factor version
   │
   ▼
4. Methodology Resolution
   - Period → methodology_version mapping
   - Activity category → methodology section
   │
   ▼
4. Canonical Calculation
   - decimal.js arithmetic
   - Gas breakdown (CO2, CH4, N2O)
   - Unit conversion tracking
   - Uncertainty propagation (analytical)
   │
   ▼
5. Ledger Persistence
   - Immutable record
   - Pinned versions (factor, methodology, engine)
   - Gas breakdown + uncertainty
   - Provenance JSON
   │
   ▼
6. Aggregation
   - Hierarchy traversal
   - Consolidation approach applied
   - Base year comparison
   - Intensity metrics
```

### Evidence Flow

```
1. Evidence Uploaded (Manual/AI/CSV/ERP)
   │
   ▼
2. AI Extraction (if applicable)
   - Tesseract.js OCR
   - Structured data output
   - Confidence scoring
   │
   ▼
3. Evidence Linked to Activity
   - Direct FK: emission_evidence.activity_id
   - Evidence type classification
   - Confidence scoring
   │
   ▼
4. Verification (optional)
   - Reviewer assigns MEASURED/ESTIMATED/DERIVED/ASSUMED
   - Updates quality_tier on activity
   │
   ▼
5. Immutable Storage
   - IPFS for files
   - DB for metadata + hash
   - Blockchain anchor (optional)
```

---

## Database Schema Summary

### Core Domain Tables (Phase 1)

| Table | Purpose | Key Relationships |
|-------|---------|-------------------|
| `organizations` | Root entities | parent_org_id (self), consolidation_approach_id |
| `business_units` | Subsidiaries/divisions | org_id, parent_bu_id, consolidation_approach_id |
| `consolidation_approaches` | GHGP approaches | equity_share, financial_control, operational_control |
| `facility_types` | Facility classification | Maps to GHGP categories |
| `facilities` | Physical locations | bu_id, org_id, facility_type_id |
| `asset_types` | Equipment classification | Maps to GHGP source categories |
| `assets` | Equipment/vehicles | facility_id, asset_type_id |
| `emission_sources` | GHGP classification points | facility_id, asset_id, ghgp_scope, category |
| `source_activity_mapping` | Source→Activity links | source_id, activity_category_code, methodology |
| `reporting_periods` | Temporal boundaries | org_id, bu_id, period_type, dates |
| `base_years` | GHGP base years | org_id, bu_id, year, emissions, policy |
| `base_year_recalculations` | Recalculation audit trail | base_year_id, trigger, before/after |
| `structural_changes` | Recalculation triggers | org_id, change_type, significance |
| `data_quality_tiers` | MEASURED/ESTIMATED/DERIVED/ASSUMED | Uncertainty defaults |
| `evidence_types` | Evidence classification | 14 types |
| `methodology_versions` | Versioned methodologies | template_code, version, dates |
| `period_methodology_mapping` | Period→Methodology | period_id, methodology_version_id |

### Enhanced Existing Tables (Migration 032)

| Table | Key Additions |
|-------|---------------|
| `emission_activities` | quality_tier, evidence_id, source_id, facility_id, asset_id, emission_source_id, bu_id, methodology_version_id, factor_version_id, period_id, normalized_quantity/unit, unit_conversion_applied, uncertainty_pct, gas breakdown, allocation, verification_status, biogenic_co2, avoided_emissions |
| `emission_evidence` | evidence_type_code, activity_id, extraction_method, confidence_score, ai_extracted_data, extraction_confidence, retention_until, file_hash_sha256, verified_by/at/notes |
| `emission_calculations` | factor_version_id, methodology_version_id, engine_version, unit_conversion_applied, normalized_quantity/unit, uncertainty_pct, ghg_breakdown, allocation, verification_status |

### Lookup/Reference Tables

| Table | Purpose |
|-------|---------|
| `consolidation_approaches` | equity_share, financial_control, operational_control |
| `facility_types` | 10 types mapping to GHGP |
| `asset_types` | 13 types with fuel mapping |
| `data_quality_tiers` | MEASURED, ESTIMATED, DERIVED, ASSUMED |
| `evidence_types` | 14 evidence types |
| `methodology_versions` | Versioned methodologies |
| `consolidation_approaches` | 3 GHGP approaches |

---

## API Surface (Emissions)

### Core Endpoints

| Method | Endpoint | Purpose |
|--------|----------|---------|
| POST | `/api/emissions/calculate` | Single canonical calculation |
| POST | `/api/emissions/calculate/bulk` | Bulk calculation |
| GET | `/api/emissions/factors` | Factor queries |
| POST | `/api/emissions/factors` | Factor management (admin) |
| GET | `/api/emissions/methodologies/:code` | Methodology + categories |
| POST | `/api/emissions/validate` | Activity validation |

### Domain Management

| Method | Endpoint | Purpose |
|--------|----------|---------|
| CRUD | `/api/organizations` | Organization hierarchy |
| CRUD | `/api/business-units` | Business units |
| CRUD | `/api/facilities` | Facilities |
| CRUD | `/api/assets` | Assets |
| CRUD | `/api/emission-sources` | Emission sources |
| CRUD | `/api/reporting-periods` | Reporting periods |
| CRUD | `/api/base-years` | Base years |
| POST | `/api/base-years/:id/recalculate` | Trigger recalculation |
| CRUD | `/api/structural-changes` | Structural change log |

### Activity Data

| Method | Endpoint | Purpose |
|--------|----------|---------|
| POST | `/api/emissions/log` | Single activity (via canonical engine) |
| POST | `/api/emissions/bulk` | Bulk activities |
| GET | `/api/emissions/activities` | Query with filters |
| PATCH | `/api/emissions/activities/:id/state` | Maker-Checker workflow |
| POST | `/api/emissions/activities/:id/adjustment` | Tracked adjustment |
| GET | `/api/emissions/activities/:id/lineage` | Full provenance |

### Evidence

| Method | Endpoint | Purpose |
|--------|----------|---------|
| POST | `/api/emissions/evidence` | Upload evidence |
| GET | `/api/emissions/evidence/:id` | Retrieve |
| POST | `/api/emissions/evidence/:id/verify` | Verify evidence |
| POST | `/api/emissions/evidence/:id/anchor` | Blockchain anchor |

### Reporting

| Method | Endpoint | Purpose |
|--------|----------|---------|
| POST | `/api/reports/generate` | Generate report (PDF/Excel/CSV) |
| GET | `/api/reports/history` | Report history |
| GET | `/api/reports/:id/download` | Download report |

---

## Security Architecture

### Tenant Isolation

- `ledgerScope()` helper enforces org_id/BU scope
- Row-level security via query scoping
- Read replica routing respects tenant

### Authorization (RBAC)

| Role | Permissions |
|------|-------------|
| owner | Full org access, boundary definition, base year mgmt |
| admin | Org management, member mgmt, all emissions CRUD |
| manager | BU/facility mgmt, emissions write, approval |
| emissions_lead | Emissions CRUD, source mgmt, calculations |
| verifier | Read + verification workflow |
| viewer | Read only |

### Data Protection

- Encryption at rest (Supabase managed)
- TLS in transit
- PII minimization (no unnecessary personal data)
- Evidence files → IPFS with access control
- Audit logs immutable

---

## Observability

### Metrics (Prometheus)

- Calculation latency (p50, p95, p99)
- Queue depth (PDF, bulk calc)
- Factor cache hit rate
- Aggregation latency by org size
- Error rates by endpoint

### Logging (Pino + OpenTelemetry)

- Structured JSON logs
- Correlation IDs across services
- Calculation provenance in logs
- Audit log correlation

### Tracing

- OpenTelemetry instrumentation
- Distributed traces for calculation flows
- Database query tracing
- External API call tracing

---

## Deployment Architecture

```
CDN/Frontend (Vercel) → API Gateway (Express) → Worker (Calc/PDF) (Bull/Redis)
                           │
                    ┌──────┴──────┐
                    ▼             ▼
             Primary PostgreSQL  Read Replica
             (Supabase)          (Supabase)
                    │             │
                    ▼             ▼
             Redis (Upstash)   IPFS (Pinata)
```

---

## Migration Strategy

### Phase 1 → 2 Migration

1. Run new migrations (029-032)
2. Backfill existing `emission_activities` with:
   - `quality_tier` = 'ESTIMATED' (default)
   - `bu_id` from user's org membership
   - `period_id` from reporting period matching activity date
4. Link existing evidence where possible

### Backward Compatibility

- Existing `emission_reports` table preserved
- Legacy `emission_activities` queries still work (new columns nullable)
- API versioning for breaking changes
- Feature flags for gradual rollout

---

## Testing Strategy

### Unit Tests (Phase 4+)
- Calculation engine: property-based (same input → same output)
- Factor resolution: date boundaries, version pinning
- Unit conversion: valid/invalid conversions
- Aggregation: hierarchy traversal, consolidation approaches

### Integration Tests
- Full calculation pipeline (ingest → validate → calculate → ledger)
- Base year recalculation triggers
- Structural change detection
- Report generation from ledger

### Adversarial Tests
- Floating-point precision attacks
- Factor version manipulation
- Cross-tenant data leakage
- Idempotency violations
- Race conditions in approvals

### Regression Tests
- Financial invariants (existing)
- Report output stability
- Migration up/down cycles

---

## Open Questions (from OPEN_QUESTIONS.md)

1. **OQ-001**: `emission_activities` table schema in Supabase — need direct query
2. **OQ-002**: `decimal.js` vs `BigInt` for precision — benchmark both
3. **OQ-003**: Factor resolution cache strategy — Redis TTL vs in-memory LRU
4. **OQ-004**: Unit conversion versioning granularity — per-methodology recommended
5. **OQ-005**: Org hierarchy depth — max 5 levels proposed
6. **OQ-006**: Base year recalculation threshold — >5% + methodology + factor version
7. **OQ-007**: Market instrument allocation — user-defined with pro-rata default
8. **OQ-008**: Indian residual mix factor — research needed
9. **OQ-009**: EEIO data source — EXIOBASE primary, DEFRA fallback
10. **OQ-015**: Multi-tenant calculation isolation — per-tenant queues, caches

---

## Next Steps (Phase 2)

1. **Emission Factor Registry** — Enhanced factor CRUD, version resolution service, authoritative seed data
2. **Unit & Normalization Engine** — Conversion service, validation rules
3. **Canonical Calculation Engine** — `decimal.js` implementation, gas breakdown, uncertainty
4. **Pathway Migration** — All 6 pathways to canonical engine
5. **Evidence & Quality** — Quality tier enforcement, evidence linkage

---

*End of Architecture Document*