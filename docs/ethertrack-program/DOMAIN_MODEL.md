# EtherTrack Emissions Platform — Domain Model

**Version**: 1.0
**Phase**: 1 — Canonical Carbon Accounting Domain Model
**Date**: 2026-08-24
**Status**: DESIGN COMPLETE — Migrations Created

---

## Overview

This document defines the canonical domain model for EtherTrack's emissions accounting platform. The model implements GHG Protocol Corporate Standard organizational and operational boundaries with full audit traceability.

---

## Core Domain Entities

### 1. Organizational Hierarchy (GHGP Organizational Boundaries)

```
Organization (Root)
    │
    ├── consolidation_approach: equity_share | financial_control | operational_control
    ├── base_year: INTEGER
    ├── base_year_recalculation_policy: JSONB
    ├── net_zero_target_year: INTEGER
    │
    ├── BusinessUnit (Subsidiary, Division, Plant Group)
    │   ├── consolidation_approach: equity_share | financial_control | operational_control
    │   ├── equity_share_pct: NUMERIC(5,2)
    │   ├── includes_scope_1/2/3: BOOLEAN
    │   │
    │   └── Facility (Physical Location)
    │       ├── facility_type: manufacturing_plant | power_plant | office_building | ...
    │       ├── includes_scope_1/2/3: BOOLEAN
    │       ├── ownership_type: owned | leased | operated | joint_venture
    │       ├── control_type: operational | financial | equity
    │       │
    │       ├── Asset (Equipment, Vehicle, Building, System)
    │       │   ├── asset_type: boiler | generator | vehicle_light | refrigeration_unit | ...
    │       │   ├── fuel_type, capacity, efficiency_pct
    │       │   ├── includes_scope_1/2/3: BOOLEAN
    │       │   │
    │       │   └── EmissionSource (GHGP Classification Point)
    │       │       ├── ghgp_scope: 1 | 2 | 3
    │       │       ├── ghgp_category: Stationary Combustion | Mobile Combustion | Fugitive | Process
    │       │       ├── ghgp_subcategory: Boiler | Vehicle Fleet | Refrigerant | Cement Kiln
    │       │       ├── default_factor_id → emission_factors
    │       │       ├── activity_category_code → activity_categories
    │       │       ├── methodology_template_code → methodology_templates
    │       │       ├── is_metered, meter_id, measurement_frequency
    │       │       ├── default_quality_tier: MEASURED | ESTIMATED | DERIVED | ASSUMED
    │       │       └── uncertainty_pct
    │       │
    │       │       └── Source-Activity Mapping
    │       │           ├── activity_category_code
    │       │           ├── methodology_template_code
    │       │           ├── is_primary
    │       │           └── default_factor_id (override)
```

---

## Entity Definitions

### Organization (`organizations`)

| Field | Type | Description |
|-------|------|-------------|
| `org_id` | UUID | Primary key |
| `parent_org_id` | UUID | Self-ref for holding company structures |
| `name` | VARCHAR(300) | Display name |
| `legal_name` | VARCHAR(300) | Legal registered name |
| `registration_number` | VARCHAR(100) | CIN (India), company registration |
| `tax_id` | VARCHAR(100) | GSTIN, PAN, etc. |
| `consolidation_approach_id` | UUID | FK → consolidation_approaches |
| `base_year` | INTEGER | GHGP base year |
| `base_year_recalculation_policy` | JSONB | Triggers, thresholds |
| `net_zero_target_year` | INTEGER | Target year |
| `net_zero_target_scope` | VARCHAR(50) | scope_1_2, scope_1_2_3, etc. |

**Hierarchy Closure**: `organization_hierarchy` table maintains ancestor/descendant paths with depth for efficient querying.

### Business Unit (`business_units`)

| Field | Type | Description |
|-------|------|-------------|
| `bu_id` | UUID | Primary key |
| `org_id` | UUID | FK → organizations |
| `parent_bu_id` | UUID | Self-ref for nested BUs |
| `consolidation_approach_id` | UUID | Override org-level approach |
| `equity_share_pct` | NUMERIC(5,2) | For equity share consolidation |
| `includes_scope_1/2/3` | BOOLEAN | GHGP boundary per BU |

**Hierarchy Closure**: `business_unit_hierarchy` table for ancestor queries.

### Consolidation Approaches (`consolidation_approaches`)

Pre-seeded GHGP-standard approaches:
- `equity_share` — Consolidate by ownership percentage
- `financial_control` — Consolidate where financial control exists
- `operational_control` — Consolidate where operational control exists (default)

---

## Facility & Asset Registry

### Facility Types (`facility_types`)

Pre-seeded types mapping to GHGP categories:
- `manufacturing_plant` → Stationary Combustion / Process Emissions
- `power_plant` → Stationary Combustion
- `office_building` → Purchased Electricity / Heating / Cooling
- `warehouse` → Purchased Electricity / Mobile Combustion
- `data_center` → Purchased Electricity
- `fleet_depot` → Mobile Combustion
- `mining_site` → Stationary Combustion / Fugitive / Process
- `agricultural_farm` → Agriculture / LULUCF
- `waste_facility` → Waste

### Facility (`facilities`)

| Field | Type | Description |
|-------|------|-------------|
| `facility_id` | UUID | Primary key |
| `bu_id` | UUID | FK → business_units |
| `org_id` | UUID | FK → organizations |
| `facility_type_id` | UUID | FK → facility_types |
| `ownership_type` | VARCHAR(50) | owned, leased, operated, joint_venture |
| `control_type` | VARCHAR(50) | operational, financial, equity |
| `equity_share_pct` | NUMERIC(5,2) | For equity consolidation |

### Asset Types (`asset_types`)

Pre-seeded with GHGP source category mapping:
- `boiler` → Stationary Combustion — fuels: natural_gas, diesel, fuel_oil, coal, biomass
- `generator` → Stationary Combustion — fuels: diesel, natural_gas, biogas
- `vehicle_light` → Mobile Combustion — fuels: petrol, diesel, cng, electricity
- `vehicle_heavy` → Mobile Combustion — fuels: diesel, cng, lng, electricity
- `refrigeration_unit` → Fugitive Emissions — refrigerants: r410a, r22, r32, r134a, ammonia
- `process_reactor` → Process Emissions
- `building` → Purchased Electricity / Heating / Cooling

### Asset (`assets`)

| Field | Type | Description |
|-------|------|-------------|
| `asset_id` | UUID | Primary key |
| `facility_id` | UUID | FK → facilities |
| `asset_type_id` | UUID | FK → asset_types |
| `fuel_type` | VARCHAR(50) | Primary fuel |
| `fuel_types` | JSONB | All fuels used |
| `capacity` | JSONB | { metric: value, unit } e.g., { "thermal_mw": 10 } |
| `efficiency_pct` | NUMERIC(5,2) | Thermal/electrical efficiency |

### Emission Source (`emission_sources`)

**Most granular GHGP classification point**

| Field | Type | Description |
|-------|------|-------------|
| `source_id` | UUID | Primary key |
| `asset_id` | UUID | FK → assets (nullable for facility-level) |
| `facility_id` | UUID | FK → facilities (required) |
| `ghgp_scope` | INTEGER | 1, 2, or 3 (CHECK constraint) |
| `ghgp_category` | VARCHAR(100) | Stationary Combustion, Mobile Combustion, Fugitive, Process |
| `ghgp_subcategory` | VARCHAR(100) | Boiler, Vehicle Fleet, Refrigerant, Cement Kiln |
| `activity_category_code` | VARCHAR(50) | Links to activity_categories |
| `methodology_template_code` | VARCHAR(50) | Links to methodology_templates |
| `default_factor_id` | UUID | FK → emission_factors |
| `is_metered` | BOOLEAN | Has continuous measurement |
| `meter_id` | VARCHAR(100) | Meter identifier |
| `measurement_frequency` | VARCHAR(50) | continuous, hourly, daily, monthly |
| `default_quality_tier` | VARCHAR(20) | MEASURED, ESTIMATED, DERIVED, ASSUMED |
| `uncertainty_pct` | NUMERIC(5,2) | Default uncertainty |

**Source-Activity Mapping** (`source_activity_mapping`):
- Links sources to activity categories per methodology
- Supports factor overrides per source

---

## Temporal Boundaries

### Reporting Periods (`reporting_periods`)

| Field | Type | Description |
|-------|------|-------------|
| `period_id` | UUID | Primary key |
| `org_id` / `bu_id` | UUID | Scope (org or BU level) |
| `period_type` | VARCHAR(50) | fiscal_year, calendar_year, quarter, month, custom |
| `start_date` / `end_date` | DATE | Period boundaries |
| `is_ghgp_reporting_period` | BOOLEAN | Main annual period |
| `is_base_year_period` | BOOLEAN | Marks base year |
| `status` | VARCHAR(50) | open, closed, locked, archived |

### Base Years (`base_years`)

| Field | Type | Description |
|-------|------|-------------|
| `base_year_id` | UUID | Primary key |
| `org_id` / `bu_id` | UUID | Scope |
| `year` | INTEGER | Base year (e.g., 2023) |
| `scope1_base` | NUMERIC(15,3) | Base year Scope 1 |
| `scope2_location_base` | NUMERIC(15,3) | Base year Scope 2 location |
| `scope2_market_base` | NUMERIC(15,3) | Base year Scope 2 market |
| `scope3_base` | NUMERIC(15,3) | Base year Scope 3 |
| `recalculation_policy` | JSONB | Triggers, thresholds |

**Recalculation Triggers** (in policy):
- `structural_change_threshold_pct`: 5.0%
- `methodology_change_trigger`: true
- `factor_version_change_trigger`: true
- `factor_version_change_threshold_pct`: 1.0%
- `significance_threshold_pct`: 5.0%

### Recalculation Log (`base_year_recalculations`)

Complete audit trail for every base year recalculation:
- Trigger type: structural_change, methodology_change, factor_version_change, manual, error_correction
- Before/after emissions per scope
- Change percentages
- Approval workflow

### Structural Changes (`structural_changes`)

Tracks events triggering recalculation:
- Types: acquisition, divestment, facility_add, facility_remove, merger, demerger, outsourcing, insourcing, boundary_change
- Significance assessment against thresholds
- Resolution status tracking

---

## Activity Data Model (Enhanced)

### Data Quality Tiers (`data_quality_tiers`)

| Tier | Code | Typical Uncertainty | GHGP Equivalent |
|------|------|---------------------|-----------------|
| 1 | MEASURED | ±2% | Direct measurement |
| 2 | ESTIMATED | ±15% | Engineering calculation |
| 3 | DERIVED | ±30% | Derived data |
| 4 | ASSUMED | ±50% | Assumed/Proxy data |

### Enhanced Emission Activities (`emission_activities`)

**New Columns Added** (migration 032):

| Column | Type | Purpose |
|--------|------|---------|
| `quality_tier` | VARCHAR(20) | MEASURED/ESTIMATED/DERIVED/ASSUMED (FK) |
| `evidence_id` | UUID | Direct evidence linkage |
| `source_id` | UUID | FK → emission_sources |
| `facility_id` | UUID | FK → facilities |
| `asset_id` | UUID | FK → assets |
| `emission_source_id` | UUID | FK → emission_sources |
| `bu_id` | UUID | FK → business_units |
| `methodology_version_id` | UUID | FK → methodology_versions |
| `calculation_engine_version` | VARCHAR(50) | Engine version used |
| `factor_version_id` | UUID | FK → emission_factor_versions |
| `period_id` | UUID | FK → reporting_periods |
| `normalized_quantity` | NUMERIC(20,6) | After unit conversion |
| `normalized_unit` | VARCHAR(50) | Standard unit |
| `unit_conversion_applied` | JSONB | Conversion details |
| `uncertainty_pct` | NUMERIC(5,2) | Propagated uncertainty |
| `co2_tonnes`, `ch4_tonnes`, `n2o_tonnes`, `other_ghg_tonnes` | NUMERIC(15,6) | Gas breakdown |
| `ghg_breakdown` | JSONB | { gas: { tonnes, gwp, co2e } } |
| `allocation_method` | VARCHAR(50) | For shared sources |
| `allocation_factor` | NUMERIC(10,6) | Allocation percentage |
| `allocation_basis` | VARCHAR(100) | mass, energy, economic |
| `verification_status` | VARCHAR(50) | unverified, verified, qualified |
| `biogenic_co2_tonnes` | NUMERIC(15,6) | Separate biogenic tracking |
| `avoided_emissions_tonnes` | NUMERIC(15,6) | Renewable energy, etc. |

---

## Evidence Model (Enhanced)

### Evidence Types (`evidence_types`)

Pre-seeded: UTILITY_BILL, FUEL_RECEIPT, METER_READING, CALIBRATION_CERT, INVOICE, CONTRACT, CERTIFICATE, MANIFEST, TRAVEL_ITINERARY, EMPLOYEE_SURVEY, SUPPLIER_DATA, ERP_EXTRACT, PHOTO, OTHER

### Enhanced Evidence (`emission_evidence`)

**New Columns** (migration 032):
- `evidence_type_code` → evidence_types
- `activity_id` (FK → emission_activities) — required for non-MRV
- `extraction_method` — manual, ocr, pdf-text, ai-parser
- `confidence_score` — 0-100
- `ai_extracted_data` — JSONB from AI parser
- `extraction_confidence` — AI confidence
- `retention_until` — DATE
- `file_hash_sha256` — integrity
- `verified_by`, `verified_at`, `verification_notes`
- FK to `evidence_types`, `emission_activities`

---

## Calculation Provenance

### Enhanced Emission Calculations (`emission_calculations`)

**New Columns** (migration 032):
- `factor_version_id` → emission_factor_versions
- `methodology_version_id` → methodology_versions
- `engine_version` — calculation engine version
- `unit_conversion_applied` — JSONB
- `normalized_quantity`, `normalized_unit`
- `uncertainty_pct`
- `ghg_breakdown` — { gas: { tonnes, gwp, co2e } }
- `allocation_method`, `allocation_factor`, `allocation_basis`
- `verification_status`, `verified_by`, `verified_at`

---

## Methodology Versioning

### Methodology Versions (`methodology_versions`)

| Field | Type | Description |
|-------|------|-------------|
| `template_code` | VARCHAR(50) | FK → methodology_templates |
| `version` | VARCHAR(50) | 1.0, 2024.1, etc. |
| `effective_from` / `effective_to` | DATE | Validity period |
| `ghgp_alignment` | JSONB | GHGP chapter/section mapping |
| `iso_alignment` | JSONB | ISO 14064 alignment |

### Period-Methodology Mapping (`period_methodology_mapping`)

Links reporting periods to methodology versions with scope overrides.

---

## Relationships Summary

```
organizations (1) ──< (N) business_units
organizations (1) ──< (N) facilities (via business_units)
business_units (1) ──< (N) facilities
facilities (1) ──< (N) assets
assets (1) ──< (N) emission_sources
facilities (1) ──< (N) emission_sources (facility-level sources)
emission_sources (1) ──< (N) source_activity_mapping
source_activity_mapping (N) ──> (1) activity_categories
source_activity_mapping (N) ──> (1) methodology_templates
source_activity_mapping (N) ──> (1) emission_factors (override)

organizations (1) ──< (N) reporting_periods
organizations (1) ──< (N) base_years
base_years (1) ──< (N) base_year_recalculations
structural_changes (N) ──> (1) base_year_recalculations

emission_sources (1) ──< (N) emission_activities (via source_id)
facilities (1) ──< (N) emission_activities (via facility_id)
assets (1) ──< (N) emission_activities (via asset_id)
business_units (1) ──< (N) emission_activities (via bu_id)
organizations (1) ──< (N) emission_activities (via org_id)

emission_activities (1) ──< (1) emission_evidence (evidence_id)
emission_activities (N) ──< (1) emission_evidence (activity_id)  -- reverse
emission_activities (N) ──> (1) emission_sources
emission_activities (N) ──> (1) facilities
emission_activities (N) ──> (1) assets
emission_activities (N) ──> (1) emission_sources (source_id)
emission_activities (N) ──> (1) business_units
emission_activities (N) ──> (1) organizations
emission_activities (N) ──> (1) methodology_versions
emission_activities (N) ──> (1) emission_factor_versions
emission_activities (N) ──> (1) reporting_periods
```

---

## GHGP Compliance Mapping

| GHGP Requirement | Implementation |
|------------------|----------------|
| Organizational Boundaries | `organizations`, `business_units`, `consolidation_approaches` |
| Operational Boundaries | `facilities`, `assets`, `emission_sources` with scope/category |
| Scope 1 | `emission_sources.ghgp_scope = 1` + source categories |
| Scope 2 Location | `emission_sources.ghgp_scope = 2` + location-based factors |
| Scope 2 Market | `market_instruments` table + allocation engine (Phase 9) |
| Scope 3 | `emission_sources.ghgp_scope = 3` + 15 categories via activity_categories |
| Base Year | `base_years` + `base_year_recalculations` |
| Recalculation Policy | `base_years.recalculation_policy` + `structural_changes` |
| Data Quality | `data_quality_tiers` + `emission_activities.quality_tier` |
| Uncertainty | `emission_activities.uncertainty_pct` + propagation engine (Phase 14) |
| Evidence | `emission_evidence` linked to activities |
| Verification | `emission_activities.verification_status` + verifier workflow (Phase 17) |

---

## Migration Files Created

| Migration | Description |
|-----------|-------------|
| `029_organizations_hierarchy.sql` | Organizations, BUs, consolidation approaches, hierarchy closure |
| `030_facilities_assets_sources.sql` | Facilities, assets, emission sources, source-activity mapping |
| `031_reporting_periods_base_years.sql` | Reporting periods, base years, recalculation log, structural changes |
| `032_activity_data_enhancements.sql` | Quality tiers, evidence types, enhanced emission_activities/evidence/calculations |

---

## Next Phase Dependencies

| Phase | Depends On |
|-------|------------|
| Phase 2: Emission Factor Registry | Uses `emission_factors`, `methodology_templates`, `activity_categories` (existing) |
| Phase 3: Unit & Normalization Engine | Uses `emission_sources`, `activity_categories`, `emission_activities.normalized_*` |
| Phase 4: Calculation Engine | Uses all domain entities for contextual calculation |
| Phase 5: Pathway Migration | Migrates existing pathways to use domain context |
| Phase 6: Evidence & Quality | Uses `data_quality_tiers`, `evidence_types`, enhanced `emission_evidence` |
| Phase 7: Boundaries & Base Year | Uses all hierarchy + temporal tables |
| Phase 8-10: Scope Engines | Uses `emission_sources` classification + activity mappings |

---

*End of Domain Model Document*