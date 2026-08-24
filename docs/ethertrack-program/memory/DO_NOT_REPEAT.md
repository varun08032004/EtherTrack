# DO NOT REPEAT — EtherTrack Emissions Program

*Hard-learned lessons codified as prohibitions.*

---

## Architecture & Design

### ❌ NEVER: Create a new calculation pathway
**There must be ONE canonical calculation engine.**  
Current system has 6 pathways producing different results. Every new feature that calculates emissions MUST invoke the canonical engine. No exceptions.

### ❌ NEVER: Hardcode emission factors in route handlers
**Factors live in the database, not in code.**  
The `SERVER_EF` map in `routes/emissions.js:168-181` is the canonical example of what NOT to do. It diverges from seeded DB factors and cannot be updated without deploy.

### ❌ NEVER: Create version tables without mandatory version resolution
**A version table that isn't read is technical debt.**  
`emission_factor_versions` exists but `calculateCO2e()` ignores it. Every versioned entity must have a resolution service that is the ONLY way to read it.

### ❌ NEVER: Link evidence to workflows instead of entities
**Evidence belongs to the thing it proves, not the process that collected it.**  
`emission_evidence.plan_id` links to MRV plans; `activity_id` is nullable. Manual/CSV/AI entries have no evidence. Evidence must link directly to the activity/calculation it supports.

### ❌ NEVER: Add quality/uncertainty columns without enforcement
**Unused columns are worse than no columns — they create false confidence.**  
`uncertainty_pct` on factors, no quality tier on activities. If a column exists, it MUST be populated and used in calculations.

### ❌ NEVER: Track market instruments as factor values only
**A factor of 0.0 for RECs is not instrument tracking.**  
Real instrument tracking needs: serial, vintage, registry, allocation, retirement status. If you can't answer "which REC was used for this MWh?", it's not tracked.

### ❌ NEVER: Hardcode regulatory logic in routes or templates
**Regulations change; code deploys are slow.**  
CEA factors, BRSR fields, CCTS formulas in route handlers = technical debt. Regulatory logic belongs in a versioned rules engine.

### ❌ NEVER: Use JavaScript `number` for carbon/financial arithmetic
**Floating-point errors accumulate; not auditable.**  
All carbon arithmetic must use `decimal.js` (or equivalent arbitrary-precision library). This includes aggregation, not just single calculations.

### ❌ NEVER: Omit idempotency keys on write endpoints
**Retries = duplicates without idempotency.**  
Trades/subscriptions have idempotency; emissions log/bulk don't. Every mutating endpoint needs idempotency-key support.

### ❌ NEVER: Generate reports from client-supplied data
**Reports must be reproducible from the ledger.**  
Current `reports.js` takes client `emissions[]` array. Reports must be rendered from structured ledger data, not client input.

### ❌ NEVER: Claim "compliant" without third-party certification
**"Compliant" is a certification claim; "aligned" is an implementation assessment.**  
Use: "aligned", "partially aligned", "supports", "ready for", "not yet supported". Never "GHG Protocol compliant", "BRSR compliant", etc.

---

## Development Process

### ❌ NEVER: Start implementation without systematic documentation
**Current state must be documented before design.**  
The 2-hour Phase 0 documentation saved days of rework. Always: inspect → document → verify → design.

### ❌ NEVER: Trust audit/requirements without code verification
**Every finding must be verified against actual source files.**  
The `emission_activities` table was in routes but not in migrations — only discovered by checking.

### ❌ NEVER: Skip running the test suite before changes
**Broken tests mask regressions.**  
Run `npm test` and verify baseline passes before any modification.

### ❌ NEVER: Work without a clean Git baseline
**No baseline = no rollback = no safety.**  
`git status` → clean → baseline commit → then work. Always.

### ❌ NEVER: Rely on conversation memory for decisions
**Context is lost between sessions.**  
Every decision goes in `IMPORTANT_DECISIONS.md` with ADR reference. Memory files updated every milestone.

### ❌ NEVER: Advance a phase without all gates passing
**Phase gates exist for a reason.**  
Functional + Testing + Security + Data + Performance + Documentation + Verification + Git = 8 gates. No exceptions.

### ❌ NEVER: Implement a feature before its domain model exists
**Features without domain models create schema debt.**  
Phase 1 (domain model) before Phase 2+. No "we'll fix the schema later."

### ❌ NEVER: Migrate data without tested rollback
**Migrations are one-way without rollback scripts.**  
Every migration needs: forward script, rollback script, test on production-scale snapshot.

### ❌ NEVER: Break marketplace functionality for emissions improvements
**EtherTrack is a carbon credit marketplace FIRST.**  
Emissions tracking is a module. All changes must preserve marketplace APIs, database, and tests. Phase 8 principle.

---

## Code Patterns

### ❌ NEVER: `const FACTOR_MAP = { ... }` in route files
**Use**: `FactorResolutionService.resolve(factorCode, date)`

### ❌ NEVER: `quantity * factor` with JavaScript `number`
**Use**: `new Decimal(quantity).times(factor)`

### ❌ NEVER: `unit === factor.unitDenominator` without conversion
**Use**: `UnitConversionService.convert(quantity, fromUnit, toUnit)`

### ❌ NEVER: `activity.quality_tier` optional
**Use**: `NOT NULL` constraint + default by ingestion channel

### ❌ NEVER: `evidence.plan_id` without `evidence.activity_id`
**Use**: Direct FK to activity; plan_id for MRV context only

### ❌ NEVER: `factor.uncertainty_pct` without propagation
**Use**: `UncertaintyEngine.propagate(factorUncertainty, activityUncertainty)`

### ❌ NEVER: `market_factor = 0.0` for REC
**Use**: `MarketInstrumentRegistry.allocate(consumption, instruments)`

### ❌ NEVER: `if (regulation === 'BRSR') { ... }` in route handlers
**Use**: `RulesEngine.evaluate('BRSR', orgId, period)`

### ❌ NEVER: `Math.round(total * 0.18)` for carbon math
**Use**: `Decimal(total).times('0.18')`

### ❌ NEVER: `app.post('/emissions/log', ...)` without idempotency
**Use**: `app.post('/emissions/log', idempotencyMiddleware, ...)`

### ❌ NEVER: `generateReport({ emissions: clientArray })`
**Use**: `generateReport(LedgerService.getStructuredData(orgId, year))`

### ❌ NEVER: `console.log("GHG Protocol compliant")`
**Use**: `console.log("GHG Protocol aligned — see COMPLIANCE_MATRIX.md")`

---

## Checklist for Code Review

Every PR touching emissions must answer **NO** to all:

- [ ] Does this create a new calculation pathway?
- [ ] Does this hardcode a factor?
- [ ] Does this create a version table without a resolution service?
- [ ] Does this link evidence to a workflow instead of an entity?
- [ ] Does this add a quality/uncertainty column without enforcement?
- [ ] Does this track a market instrument as a factor only?
- [ ] Does this hardcode regulatory logic?
- [ ] Does this use `number` for carbon math?
- [ ] Does this omit idempotency on a write endpoint?
- [ ] Does this generate a report from client data?
- [ ] Does this claim "compliant" instead of "aligned"?
- [ ] Does this skip the canonical calculation engine?
- [ ] Does this lack a quality tier on activity?
- [ ] Does this skip factor version storage?
- [ ] Does this use float for aggregation?
- [ ] Does this advance a phase without gates?

**If YES to any → REQUEST CHANGES**