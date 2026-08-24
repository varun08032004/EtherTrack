# Failed Approaches — EtherTrack Emissions Program

*Documenting what didn't work to avoid repeating mistakes.*

---

## 2026-08-24: Program Initialization

### 1. Attempting to Understand Codebase Without Systematic Documentation
**What was tried**: Reading files ad-hoc, relying on memory
**Why it failed**: 100+ files across backend/frontend; too much context to hold
**Lesson**: Must create systematic documentation (CURRENT_STATE.md) before any design
**Applied**: Created CURRENT_STATE.md with API, schema, workflows, gaps

### 2. Trusting Audit Report Without Code Verification
**What was tried**: Accepting audit findings at face value
**Why it failed**: Some findings needed code-level verification (e.g., `emission_activities` table not in migrations)
**Lesson**: Every audit finding must be verified against actual code
**Applied**: Verified all 33 gaps against source files

### 3. Skipping Test Suite Baseline
**What was tried**: Assuming tests work without running them
**Why it failed**: Could have had broken tests masking issues
**Lesson**: Run full test suite before any changes
**Applied**: Verified 5/5 financial invariant tests pass

### 4. Not Establishing Git Baseline First
**What was tried**: Starting documentation without clean Git state
**Why it failed**: Risk of losing work; no rollback point
**Lesson**: `git status` → clean → baseline commit → then work
**Applied**: Confirmed clean main at `10614cae`

### 5. Relying on Conversation Memory
**What was tried**: Keeping decisions in chat context
**Why it failed**: Context lost between sessions; decisions need persistence
**Lesson**: Persistent program memory files mandatory (ADR-015)
**Applied**: Created `docs/ethertrack-program/memory/` with 7 files

---

## Historical Patterns to Avoid (From Codebase)

### 1. Hardcoded Configuration in Routes
**Pattern**: `SERVER_EF` map in `routes/emissions.js:168-181`
**Problem**: Factors can't be updated without deploy; diverges from DB
**Seen in**: Multiple route files with hardcoded constants
**Fix**: Centralized configuration service + DB-backed factors

### 2. Client-Side Authoritative Calculations
**Pattern**: `calcWithVersion()` in frontend used for preview but server uses different logic
**Problem**: Preview ≠ saved result; user sees different numbers
**Seen in**: ManualEntry, AIParser, CSVImport all preview differently
**Fix**: Single canonical engine; frontend preview calls backend or uses same logic

### 3. Version Tables Created But Not Used
**Pattern**: `emission_factor_versions` table exists (migration 013) but no code reads it
**Problem**: Schema investment wasted; historical reproducibility broken
**Seen in**: Multiple version tables potentially unused
**Fix**: Mandatory version resolution in calculation engine (ADR-002)

### 4. Evidence Linked to Wrong Entity
**Pattern**: `emission_evidence.plan_id` FK to MRV plans; `activity_id` nullable and unused
**Problem**: Manual/CSV/AI entries have no evidence trail
**Seen in**: MRV workflow only covers planned measurements
**Fix**: Direct activity-evidence FK (ADR-005)

### 5. Quality/Uncertainty Columns Created But Unused
**Pattern**: `uncertainty_pct` on factors; no quality tier on activities
**Problem**: Schema investment wasted; single-point estimates only
**Seen in**: Multiple tables with audit columns never populated
**Fix**: Mandatory quality tier + uncertainty propagation (ADR-006, ADR-009)

### 6. Market Instruments as Factors Only
**Pattern**: Scope 2 market factors (0.0, 0.041, 0.011) with no instrument tracking
**Problem**: Cannot verify REC/PPA claims; greenwashing risk
**Seen in**: BRSR auto-populate uses carbon trades as market instruments
**Fix**: Instrument registry with serial/vintage/registry (ADR-007)

### 7. Hardcoded Regulatory Logic
**Pattern**: CEA factor, BRSR fields, CCTS formulas hardcoded in routes/templates
**Problem**: Regulations change; deploy required for updates
**Seen in**: CEA V20.0 in multiple files; BRSR templates; CCTS stubs
**Fix**: Versioned rules engine (ADR-011)

### 8. Floating-Point for Financial/Carbon Math
**Pattern**: JavaScript `number` throughout calculation and aggregation
**Problem**: Rounding errors; not financial-grade
**Seen in**: All calculation pathways; fee service uses integer paise but emissions uses float
**Fix**: `decimal.js` for carbon arithmetic (ADR-013)

### 9. No Idempotency on Write Endpoints
**Pattern**: `/api/emissions/log` and `/bulk` have no idempotency keys
**Problem**: Retry = duplicate records
**Seen in**: Trades/subscriptions have idempotency; emissions don't
**Fix**: Idempotency keys on all write endpoints

### 10. Reports Generated from Client Data
**Pattern**: `reports.js` takes client-supplied `emissions` array for PDF
**Problem**: Report cannot be independently verified; client can send anything
**Seen in**: All report types (GHG, BRSR, CDP, TCFD, GRI)
**Fix**: Reports from ledger structured data (ADR-010)

---

## Anti-Patterns to Never Repeat

| Anti-Pattern | Detection | Prevention |
|--------------|-----------|------------|
| Hardcoded config in routes | grep for inline objects with business logic | Centralized config service |
| Client-authoritative calculations | Frontend computes what backend validates | Single canonical engine |
| Version tables unused | Schema has version columns but no reads | Mandatory version resolution |
| Evidence linked to wrong parent | FK points to workflow not entity | Direct entity FKs |
| Quality columns unused | Schema has quality/uncertainty but no enforcement | Mandatory quality tier |
| Instruments as factors only | Factor values for instruments but no tracking | Instrument registry |
| Regulatory logic hardcoded | Regulation values in code/templates | Versioned rules engine |
| Float for money/carbon | `number` type in aggregation | `decimal.js` |
| Missing idempotency | Write endpoints without idempotency keys | Mandatory idempotency keys |
| Reports from client data | Report generator accepts client arrays | Reports from ledger |

---

## Checklist for New Code

Before committing any emissions-related code:

- [ ] Does it use the canonical calculation engine? (or is it the engine itself?)
- [ ] Does it resolve factors via `FactorResolutionService` with version?
- [ ] Does it use `decimal.js` for arithmetic?
- [ ] Does it have a quality tier (MEASURED/ESTIMATED/DERIVED/ASSUMED)?
- [ ] Does it link evidence directly to activity?
- [ ] Does it store factor version on calculation?
- [ ] Does it have idempotency key (if write)?
- [ ] Are units explicit with conversion?
- [ ] Is regulatory logic in rules engine, not hardcoded?
- [ ] Are reports generated from ledger, not client data?

If NO to any → STOP and fix before commit.