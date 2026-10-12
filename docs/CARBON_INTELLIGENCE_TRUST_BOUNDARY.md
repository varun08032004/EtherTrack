# Carbon Intelligence Trust Boundary Architecture

## Overview

This document defines the formal trust boundary between **UNTRUSTED INTELLIGENCE** (AI extraction, parsing, interpretation) and **AUTHORITATIVE ACCOUNTING** (canonical calculation, factor resolution, immutable persistence).

## Trust Levels

```
UNTRUSTED_SOURCE
    ↓
EXTRACTED
    ↓
INFERRED
    ↓
VALIDATED
    ↓
CANONICAL
    ↓
AUTHORITATIVE
```

### UNTRUSTED_SOURCE
- Raw document text, OCR output, PDF content, spreadsheet cells, CSV rows
- User natural language input
- Supplier/API/external data
- **Cannot**: trigger accounting logic, define emission factors, define methodology, override system configuration

### EXTRACTED
- Values directly extracted from evidence spans (e.g., regex matches, OCR regions)
- Still untrusted — provenance tracked but not validated

### INFERRED
- Values derived from context (e.g., unit normalization, date parsing, activity classification)
- Must contain: `inferenceReason`, `sourceFields`, `confidence`
- Still untrusted — flagged as inferred

### VALIDATED
- Passed deterministic validation (range checks, unit compatibility, date validity, required fields)
- Still cannot override authoritative registries (factors, methodologies, taxonomies)

### CANONICAL
- Normalized according to EtherTrack taxonomy (activity codes, units, scopes, categories)
- Ready for canonical calculation pipeline

### AUTHORITATIVE
- Only canonical accounting services may create this
- Produced exclusively by: `FactorResolutionService` → `CalculationEngine` → `emission_calculations` (immutable)

---

## Ingestion Pipeline Trust Flow

```
┌─────────────────────────────────────────────────────────────────────┐
│                    UNTRUSTED INTELLIGENCE LAYER                     │
├─────────────────────────────────────────────────────────────────────┤
│  Document Classifier          │  UNTRUSTED_SOURCE → EXTRACTED       │
│  Carbon Semantic Extractor    │  EXTRACTED → INFERRED               │
│  Natural Language Parser      │  Text → EXTRACTED/INFERRED          │
│  Activity Classifier          │  Keywords → INFERRED (activity)     │
│  Anomaly Detector             │  Validation flags (still untrusted) │
│  Duplicate Detector           │  Fingerprinting (advisory)          │
│  Confidence Engine            │  Scoring (advisory, not authoritative)│
│  Review Queue                 │  Routing decisions (advisory)       │
│  Semantic Memory              │  Pattern learning (org-scoped)      │
│  Security Scanner             │  Threat detection (block/quarantine)│
└─────────────────────────────────────────────────────────────────────┘
                                ↓
                    TRUST BOUNDARY CROSSING
                                ↓
┌─────────────────────────────────────────────────────────────────────┐
│                   VALIDATION & NORMALIZATION LAYER                  │
├─────────────────────────────────────────────────────────────────────┤
│  IngestionEngine            │  Request validation, idempotency      │
│  ActivityNormalizationEngine│  INFERRED → VALIDATED → CANONICAL     │
│    - Unit normalization      │  UnitConversionService (deterministic)│
│    - Activity taxonomy map   │  activityClassifier (canonical codes) │
│    - Hierarchy resolution    │  org/facility/asset resolution        │
│    - Factor resolution prep  │  Validated input for factor service   │
└─────────────────────────────────────────────────────────────────────┘
                                ↓
┌─────────────────────────────────────────────────────────────────────┐
│                    AUTHORITATIVE ACCOUNTING LAYER                   │
├─────────────────────────────────────────────────────────────────────┤
│  FactorResolutionService    │  Authoritative factor resolution      │
│    - Point-in-time lookup   │  No AI input accepted                 │
│    - Source precedence      │  Registry only                        │
│    - Unit compatibility     │  Strict validation                    │
│    - Pinning enforcement    │  Immutable version pinning            │
│                             │                                       │
│  CalculationEngine          │  Authoritative calculation            │
│    - 7 methods (deterministic)│  No AI input accepted               │
│    - Decimal.js precision   │  Immutable results                    │
│    - Provenance + hashing   │  Immutable emission_calculations      │
│    - Version pinning        │  Immutable audit trail                │
└─────────────────────────────────────────────────────────────────────┘
```

---

## Canonical Pipeline Enforcement

**Every valid ingestion path MUST converge to:**

```
IngestionEngine
    ↓
ActivityNormalizationEngine
    ↓
FactorResolutionService
    ↓
CalculationEngine
    ↓
emission_calculations (immutable)
```

**Entry points that MUST conform:**
- Manual entry (`manualEntryAdapter.ts`)
- CSV/Excel import (`fileImportAdapter.ts`)
- AI document ingestion (`extractionOrchestrator.ts`)
- Natural language (`naturalLanguageParser.ts`)
- Future: ERP, API, Blockchain adapters

---

## Protected Fields (AI Must Never Author)

| Field | Protection | AI Treatment |
|-------|------------|--------------|
| `emissionFactor` | Registry-only | Preserve as `sourceClaim` only |
| `factorVersion` | Registry-only | Preserve as `sourceClaim` only |
| `methodologyVersion` | Registry-only | Preserve as `sourceClaim` only |
| `formulaVersion` | Registry-only | Preserve as `sourceClaim` only |
| `calculationEngineVersion` | Engine-only | Ignore AI output |
| `canonicalCO2e` | Engine-only | Ignore AI output |
| `calculationHash` | Engine-only | Ignore AI output |
| `calculationStatus` | Engine-only | Ignore AI output |
| `inputHash` | Engine-only | Ignore AI output |
| `activityType` (canonical) | Taxonomy | Map to canonical, never invent |

---

## Validation Gates

### Gate 1: IngestionEngine
- Request structure validation
- Idempotency key uniqueness
- Source type authorization
- Organization scoping

### Gate 2: ActivityNormalizationEngine
- Activity code must exist in canonical taxonomy
- Unit must be compatible with activity (unit group validation)
- Quantity must be valid number, within activity thresholds
- Date must be valid, within reporting period
- Required fields present (activity, quantity, unit, date)
- Hierarchy fields resolve to valid org/facility/asset

### Gate 3: FactorResolutionService
- Factor code must exist and be ACTIVE/APPROVED
- Version pinning: explicit or auto-resolved with pinning
- Unit compatibility with activity unit group
- Geography precedence (exact → country → global)
- No AI-provided factors accepted

### Gate 4: CalculationEngine
- Methodology must be registered
- Formula version must be registered
- All inputs validated before persistence
- Deterministic Decimal.js arithmetic
- Provenance + hashing before persistence
- Immutable persistence (SUCCESS = immutable)

---

## Security Controls at Trust Boundary

### Input Sanitization
- All untrusted input passes through `security.ts` scanner
- Prompt injection, XSS, SQL injection, command injection detection
- Malformed model output rejected with structured failure

### Output Filtering
- AI model output strictly schema-validated
- Unknown fields stripped
- Protected fields stripped from AI output before persistence
- Source claims preserved separately

### Deterministic Fallbacks
- LLM timeout/unavailable → rule-based extraction + review
- Invalid JSON → structured failure + retry
- Schema mismatch → partial extraction + review
- Rate limit → queue + backoff

### Tenant Isolation
- All AI memory scoped to `organizationId`
- Review queue scoped to organization
- Semantic memory never crosses org boundaries
- Factor registry org-scoped custom factors

---

## Audit Requirements

Every trust boundary crossing must create audit events:

1. `INGESTION_RECEIVED` — untrusted input received
2. `EXTRACTION_COMPLETE` — AI extraction done
3. `VALIDATION_PASSED/FAILED` — normalization result
4. `FACTOR_RESOLVED` — authoritative factor locked
5. `CALCULATION_COMPLETE` — authoritative result
6. `PERSISTENCE_COMPLETE` — immutable record created
7. `INTEGRITY_VERIFIED` — hash verification

---

## Related Documents

- `CARBON_INTELLIGENCE_SECURITY_MODEL.md` — Threat model and security controls
- `AI_INGESTION_PRODUCTION_READINESS.md` — Production readiness assessment
- `CHANGELOG.md` — Milestone 5.7B changes