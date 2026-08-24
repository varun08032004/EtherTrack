# Open Questions — EtherTrack Emissions Program

*Questions that need resolution before or during implementation.*

---

## Phase 0: Program Initialization

### OQ-001: `emission_activities` Table Schema Verification
**Question**: The `emission_activities` table is referenced throughout routes but does not appear in base schema or migrations 001-033. What is its exact schema in Supabase?
**Status**: OPEN
**Priority**: P0 — Blocks Phase 1 domain design
**Owner**: DB Architect
**Resolution Needed Before**: Phase 1 migration design
**Action**: Query Supabase directly: `SELECT * FROM information_schema.columns WHERE table_name = 'emission_activities'`

### OQ-002: Decimal.js vs BigInt for Precision
**Question**: ADR-013 mandates `decimal.js`. Should we use `decimal.js` (arbitrary precision decimals) or native `BigInt` with fixed-point scaling (e.g., store all values as micro-tCO2 = 1e-6 tCO2)?
**Status**: OPEN
**Priority**: P0 — Affects Phase 4 engine design
**Owner**: Calculation Engineer
**Considerations**:
- `decimal.js`: Arbitrary precision, familiar API, ~15KB gzipped
- `BigInt` + scaling: Native, zero dependencies, faster, but fixed precision
- Financial invariants tests use integer paise (BigInt pattern)
**Decision Criteria**: Benchmark both at 100k calculations; choose simpler if performance equal

### OQ-003: Factor Resolution Cache Strategy
**Question**: How to cache `FactorResolutionService` lookups without stale data?
**Status**: OPEN
**Priority**: P1 — Affects Phase 2 performance
**Owner**: Backend Lead
**Options**:
- Redis with TTL (invalidate on factor update)
- In-memory LRU with version stamps
- PostgreSQL materialized view with triggers
**Requirements**: Must respect `effective_from/to` dates; multi-tenant isolation

### OQ-004: Unit Conversion Rules Versioning
**Question**: ADR-003 requires versioned conversion rules. How granular?
**Status**: OPEN
**Priority**: P1 — Affects Phase 3 design
**Owner**: Calculation Engineer
**Options**:
- Single version for all conversions (simple)
- Per-conversion-pair versioning (granular)
- Per-methodology versioning (aligned with methodology version)
**Recommendation**: Per-methodology — conversions only valid within methodology context

### OQ-005: Organizational Hierarchy Depth
**Question**: How many levels in Organization → Business Unit → Facility → Asset → Source?
**Status**: OPEN
**Priority**: P1 — Affects Phase 1 schema
**Owner**: Domain Architect
**Constraints**:
- GHGP allows unlimited nesting
- UI complexity grows with depth
- Indian enterprises typically: Corp → Plant → Unit → Source (4 levels)
**Proposed**: Max 5 levels; configurable per org

### OQ-006: Base Year Recalculation Trigger Granularity
**Question**: What changes trigger base year recalculation?
**Status**: OPEN
**Priority**: P1 — Affects Phase 7
**Owner**: Compliance Lead
**Options**:
- Any structural change (acquisition, divestment, facility add/remove)
- Materiality threshold (e.g., >5% emissions change)
- Methodology change only
- Factor version change only
**GHGP Guidance**: "Significant changes" — need quantified threshold
**Proposed**: >5% OR methodology change OR factor version change with >1% impact

### OQ-007: Market Instrument Allocation Algorithm
**Question**: How to allocate RECs/PPAs to consumption when instruments < consumption?
**Status**: OPEN
**Priority**: P1 — Affects Phase 9
**Owner**: Scope 2 Lead
**Options**:
- Pro-rata by facility consumption
- Priority by vintage (oldest first)
- Priority by cost (cheapest first)
- User-defined allocation rules
**GHGP Guidance**: "Contractual instruments allocated to specific consumption"
**Proposed**: User-defined with pro-rata default; audit trail required

### OQ-008: Residual Mix Factor Source for India
**Question**: What residual mix factor to use for unallocated consumption in India?
**Status**: OPEN
**Priority**: P1 — Affects Phase 9
**Owner**: Compliance Lead
**Options**:
- CEA grid average (same as location-based) — defeats purpose
- CEA grid average minus renewable % — approximate
- No official Indian residual mix published — may need proxy
**Research Needed**: Check CEA, POSOCO, IREDA for residual mix publication

### OQ-009: Spend-Based Scope 3 EEIO Data Source
**Question**: Which EEIO database for Cat 1/2 spend-based factors?
**Status**: OPEN
**Priority**: P1 — Affects Phase 11
**Owner**: Scope 3 Lead
**Options**:
- EXIOBASE 3.8.2 (global, 163 sectors, 44 countries incl. India)
- DEFRA 2024 (UK-focused, some India mappings)
- GTAP 10/11 (global, older)
- Custom India IO table (MoSPI) — limited sectors
**Recommendation**: EXIOBASE primary; DEFRA fallback; document limitations

### OQ-010: Supplier Portal Data Schema
**Question**: What supplier data to collect for Scope 3 primary data?
**Status**: OPEN
**Priority**: P2 — Affects Phase 12
**Owner**: Product Lead
**Minimum Viable**:
- Supplier emissions (Scope 1+2) by facility
- Product carbon footprint (if available)
- Allocation method (mass, energy, economic)
- Verification status
**Nice to Have**: Reduction targets, renewable %, water/waste

### OQ-011: Uncertainty Monte Carlo Iterations
**Question**: How many MC iterations for assurance-grade uncertainty?
**Status**: OPEN
**Priority**: P2 — Affects Phase 14
**Owner**: Calculation Engineer
**Options**:
- 1,000 (fast, ~5% CI precision)
- 10,000 (standard, ~1.5% CI precision)
- 100,000 (high precision, slow)
**Recommendation**: 10,000 default; configurable; cache results

### OQ-012: Report Structured Data Schema Versioning
**Question**: How to version the structured JSON that feeds report renderers?
**Status**: OPEN
**Priority**: P2 — Affects Phase 15
**Owner**: Reporting Lead
**Options**:
- Semantic version in JSON root (`"schema_version": "1.2.0"`)
- Separate schema registry (like Confluent)
- Embed in methodology version
**Recommendation**: Semantic version + methodology version tuple

### OQ-013: India Regulatory Rules DSL
**Question**: What format for versioned regulatory rules?
**Status**: OPEN
**Priority**: P2 — Affects Phase 16
**Owner**: Compliance Lead
**Options**:
- JSON Logic (standard, evaluable in JS)
- Custom JSON with operator registry
- Rego/OPA (policy engine)
- CEL (Common Expression Language)
**Recommendation**: JSON Logic — lightweight, JS-native, schema-validatable

### OQ-014: Verification Workflow Assurance Levels
**Question**: Support both Limited and Reasonable assurance?
**Status**: OPEN
**Priority**: P2 — Affects Phase 17
**Owner**: Verification Lead
**Difference**: Reasonable = more testing, lower materiality, positive assurance opinion
**Recommendation**: Start with Limited; add Reasonable after Limited proven

### OQ-015: Multi-Tenant Calculation Isolation
**Question**: How to ensure calculation jobs don't leak cross-tenant data?
**Status**: OPEN
**Priority**: P0 — Security
**Owner**: Security Lead
**Current**: `ledgerScope()` helper in routes; read replica may share connections
**Needed**: 
- Calculation job queue per tenant
- Factor cache per tenant
- Audit log per tenant
- Load test with concurrent tenants

---

## Tracking

| Question | Status | Target Resolution | Owner |
|----------|--------|-------------------|-------|
| OQ-001 | OPEN | Phase 1 start | DB Architect |
| OQ-002 | OPEN | Phase 4 start | Calc Eng |
| OQ-003 | OPEN | Phase 2 start | Backend Lead |
| OQ-004 | OPEN | Phase 3 start | Calc Eng |
| OQ-005 | OPEN | Phase 1 start | Domain Arch |
| OQ-006 | OPEN | Phase 7 start | Compliance |
| OQ-007 | OPEN | Phase 9 start | Scope 2 Lead |
| OQ-008 | OPEN | Phase 9 start | Compliance |
| OQ-009 | OPEN | Phase 11 start | Scope 3 Lead |
| OQ-010 | OPEN | Phase 12 start | Product |
| OQ-011 | OPEN | Phase 14 start | Calc Eng |
| OQ-012 | OPEN | Phase 15 start | Reporting |
| OQ-013 | OPEN | Phase 16 start | Compliance |
| OQ-014 | OPEN | Phase 17 start | Verification |
| OQ-015 | OPEN | Phase 4 start | Security |

---

## Resolution Process

1. Owner researches, documents options in this file
2. Owner proposes recommendation with rationale
3. Principal Architect reviews
4. Decision recorded in IMPORTANT_DECISIONS.md
5. Question moved to RESOLVED section below

---

## Resolved Questions

*None yet — Phase 0 only*