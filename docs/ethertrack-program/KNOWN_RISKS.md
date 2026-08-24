# Known Risks — EtherTrack Emissions Platform

## Technical Risks

| ID | Risk | Likelihood | Impact | Mitigation | Status |
|----|------|------------|--------|------------|--------|
| RISK-001 | Calculation engine rewrite breaks existing emissions data | HIGH | CRITICAL | Comprehensive regression test suite; parallel run old vs new; staged migration | PLANNED (Phase 4-5) |
| RISK-002 | Database migrations for new domain model fail on production data | MEDIUM | HIGH | Test migrations on production-scale snapshot; rollback scripts ready; blue-green deploy | PLANNED (Phase 1) |
| RISK-003 | High-precision arithmetic (decimal.js) performance at scale | MEDIUM | MEDIUM | Benchmark early; cache factor resolutions; async calculation jobs for bulk | PLANNED (Phase 4, 23) |
| RISK-004 | Factor version resolution incorrect for edge dates | MEDIUM | HIGH | Property-based tests for all date boundaries; audit against known historical factors | PLANNED (Phase 2) |
| RISK-005 | Unit conversion introduces scientific errors | MEDIUM | HIGH | Only allow validated conversions; deny invalid; extensive unit tests | PLANNED (Phase 3) |
| RISK-006 | Scope 3 spend-based engine accuracy depends on EEIO data quality | HIGH | MEDIUM | Use multiple EEIO sources (EXIOBASE, DEFRA); confidence intervals; supplier override | PLANNED (Phase 11) |
| RISK-007 | Report generation from ledger too slow for large orgs | MEDIUM | MEDIUM | Pre-aggregated materialized views; async PDF queue; streaming CSV | PLANNED (Phase 15, 23) |
| RISK-008 | Real-time SSE connections exhaust server resources | LOW | MEDIUM | Connection limits; heartbeat cleanup; horizontal scaling | MONITORED |
| RISK-009 | AI Parser Tesseract.js bundle size / load time | MEDIUM | LOW | Lazy load; language pack detection; WASM caching | EXISTING (partial) |
| RISK-010 | Puppeteer/Chromium memory leaks in PDF queue | MEDIUM | MEDIUM | Pool management; restart workers; memory limits; monitoring | EXISTING |

## Regulatory & Compliance Risks

| ID | Risk | Likelihood | Impact | Mitigation | Status |
|----|------|------------|--------|------------|--------|
| RISK-011 | BRSR Core requirements change (SEBI circular updates) | HIGH | HIGH | Versioned regulatory rules engine; automated compliance matrix; monitoring SEBI | PLANNED (Phase 16) |
| RISK-012 | CCTS/PAT rules not finalized / change frequently | HIGH | HIGH | Implement as configurable rules; not hardcoded; abstraction layer | PLANNED (Phase 16) |
| RISK-013 | GHG Protocol updates (new Scope 3 guidance, Land Sector) | MEDIUM | HIGH | Methodology versioning; automated update notifications | PLANNED (Phase 10, 21) |
| RISK-014 | ISO 14064-1:2018 vs 2006 differences not handled | MEDIUM | MEDIUM | Methodology registry with version selection | PLANNED (Phase 21) |
| RISK-015 | Indian RECs / green tariff rules evolve | HIGH | MEDIUM | Instrument registry with regulatory metadata | PLANNED (Phase 9) |
| RISK-016 | False compliance claims (marketing vs reality) | MEDIUM | CRITICAL | Strict "no fake compliance" principle; documented alignment status | ENFORCED |
| RISK-017 | Auditor rejects platform due to reproducibility gaps | HIGH | CRITICAL | Phase 4-5 explicitly target reproducibility; adversarial testing | PLANNED (Phase 4-5, 25) |

## Business & Operational Risks

| ID | Risk | Likelihood | Impact | Mitigation | Status |
|----|------|------------|--------|------------|--------|
| RISK-018 | Scope creep — attempting too many phases in parallel | HIGH | HIGH | Strict phase gates; one phase at a time; milestone reporting | ENFORCED |
| RISK-019 | Key engineer knowledge loss (bus factor) | MEDIUM | HIGH | Persistent program memory; comprehensive documentation; pair programming | ENFORCED |
| RISK-020 | Carbon credit marketplace functionality regresses | LOW | CRITICAL | Separate test suites; marketplace code isolated; Phase 8 principle | ENFORCED |
| RISK-021 | Customer data migration from old emission_reports | MEDIUM | MEDIUM | Migration scripts tested on production snapshot; dual-write period | PLANNED (Phase 1) |
| RISK-022 | Enterprise sales blocked by missing features | HIGH | HIGH | Phase prioritization aligned with enterprise demand (BRSR, CCTS, Scope 3) | TRACKED |
| RISK-023 | Competitor launches superior India-specific platform | MEDIUM | HIGH | Focus on calculation correctness + regulatory depth as moat | STRATEGIC |
| RISK-024 | Regulatory deadline missed (BRSR mandatory for top 1000) | HIGH | HIGH | BRSR Phase 16 prioritized; CCTS/PAT parallel tracks | TRACKED |
| RISK-025 | Technical debt accumulation during rapid development | HIGH | MEDIUM | Code review standards; architecture decision records; refactoring budget | ENFORCED |

## Security Risks

| ID | Risk | Likelihood | Impact | Mitigation | Status |
|----|------|------------|--------|------------|--------|
| RISK-026 | Tenant isolation bypass via org_id manipulation | LOW | CRITICAL | `ledgerScope()` helper enforced; integration tests for cross-tenant access | TESTED |
| RISK-027 | Malicious file upload (AI Parser, CSV, evidence) | MEDIUM | HIGH | File type validation; size limits; sandboxed processing; virus scan | PARTIAL |
| RISK-028 | Calculation engine parameter injection | LOW | HIGH | Input validation; no eval; typed inputs | PLANNED |
| RISK-029 | Audit log tampering | LOW | HIGH | Blockchain anchoring; append-only tables; crypto verification | PARTIAL |
| RISK-030 | Privilege escalation via role confusion | LOW | HIGH | RBAC testing; admin 2FA; least privilege | TESTED |

## Risk Tracking

| Risk ID | Current Status | Last Reviewed | Owner | Next Review |
|---------|----------------|---------------|-------|-------------|
| RISK-001 | PLANNED | 2026-08-24 | Principal Architect | Phase 4 start |
| RISK-002 | PLANNED | 2026-08-24 | DB Architect | Phase 1 start |
| RISK-003 | PLANNED | 2026-08-24 | Performance Eng | Phase 4 start |
| RISK-004 | PLANNED | 2026-08-24 | Calculation Eng | Phase 2 start |
| RISK-005 | PLANNED | 2026-08-24 | Calculation Eng | Phase 3 start |
| RISK-006 | PLANNED | 2026-08-24 | Scope 3 Lead | Phase 11 start |
| RISK-007 | PLANNED | 2026-08-24 | Reporting Lead | Phase 15 start |
| RISK-008 | MONITORED | 2026-08-24 | Backend Lead | Monthly |
| RISK-009 | EXISTING | 2026-08-24 | Frontend Lead | Phase 5 |
| RISK-010 | EXISTING | 2026-08-24 | DevOps | Ongoing |
| RISK-011 | PLANNED | 2026-08-24 | Compliance Lead | Phase 16 |
| RISK-012 | PLANNED | 2026-08-24 | Compliance Lead | Phase 16 |
| RISK-013 | PLANNED | 2026-08-24 | Methodology Lead | Phase 10 |
| RISK-014 | PLANNED | 2026-08-24 | Methodology Lead | Phase 21 |
| RISK-015 | PLANNED | 2026-08-24 | Scope 2 Lead | Phase 9 |
| RISK-016 | ENFORCED | 2026-08-24 | Principal Architect | Every milestone |
| RISK-017 | PLANNED | 2026-08-24 | QA Lead | Phase 4-5, 25 |
| RISK-018 | ENFORCED | 2026-08-24 | TPM | Every milestone |
| RISK-019 | ENFORCED | 2026-08-24 | Principal Architect | Ongoing |
| RISK-020 | ENFORCED | 2026-08-24 | Principal Architect | Every milestone |
| RISK-021 | PLANNED | 2026-08-24 | Data Eng | Phase 1 |
| RISK-022 | TRACKED | 2026-08-24 | TPM | Monthly |
| RISK-023 | STRATEGIC | 2026-08-24 | Leadership | Quarterly |
| RISK-024 | TRACKED | 2026-08-24 | TPM | Monthly |
| RISK-025 | ENFORCED | 2026-08-24 | Principal Architect | Every milestone |
| RISK-026 | TESTED | 2026-08-24 | Security Lead | Phase 22 |
| RISK-027 | PARTIAL | 2026-08-24 | Security Lead | Phase 22 |
| RISK-028 | PLANNED | 2026-08-24 | Security Lead | Phase 22 |
| RISK-029 | PARTIAL | 2026-08-24 | Security Lead | Phase 22 |
| RISK-030 | TESTED | 2026-08-24 | Security Lead | Phase 22 |