# Production Readiness Assessment

**Audit Date:** 1 December 2026  
**Product:** EtherTrack Carbon Intelligence  
**Phase:** 6 — Production Readiness Assessment

---

## 1. Application Reliability

| Area | Status | Evidence |
|------|--------|----------|
| **Startup** | ⚠️ Not verified | `server.js` has fatal env checks, TOTP validation, but never test-run |
| **Backend Health** | ✅ `/health` endpoint | Checks DB, returns latency, uptime, env |
| **Frontend Build** | ⚠️ Not verified | CRA build, no CI verification |
| **API Stability** | ⚠️ Mixed | 82 failing tests, many env-related |
| **Database Availability** | ✅ Pool health monitor | 10s interval, logs pressure at 80% |
| **Redis Availability** | ⚠️ Optional | Graceful degradation if unavailable |
| **Error Handling** | ✅ Global handler | Sentry + structured logging + safe prod messages |
| **Retry Mechanisms** | ✅ DB retries | 3 retries, 500ms base, retriable codes |
| **Timeout Handling** | ✅ 15s query, 5s connect | `QUERY_TIMEOUT_MS`, `CONNECT_TIMEOUT_MS` |
| **Graceful Failure** | ✅ Shutdown handler | SIGTERM/SIGINT → drain → close pools → exit |
| **Logging** | ✅ Structured JSON | Request/response with requestId, duration, userId |

### Startup Sequence Risks
1. **Blockchain init** — fails silently if `ALCHEMY_RPC`/`MARKETPLACE_ADDRESS` missing
2. **ERP cron** — fails silently if DB unavailable
3. **Settlement processor** — fails silently
4. **Email worker** — fails silently
5. **No health check aggregation** — individual service failures don't prevent startup

---

## 2. Data Reliability

| Area | Status | Evidence |
|------|--------|----------|
| **Database Constraints** | ✅ Extensive | PK, FK, CHECK, UNIQUE, NOT NULL on all tables |
| **Transaction Handling** | ✅ `withTransaction()` | BEGIN/COMMIT/ROLLBACK wrapper |
| **Idempotency** | ✅ Multi-layer | Idempotency-Key header, DB unique indexes |
| **Duplicate Prevention** | ✅ Constraints | `uc_emission_user_date_activity_qty`, etc. |
| **Ledger Reconciliation** | ✅ View exists | `ghg_ledger_reconciliation` — NOT SCHEDULED |
| **Historical Preservation** | ✅ Immutable ledger | Trigger-enforced, SUPERSEDED/REVERSED only |
| **Backup** | ⚠️ Cron exists | `scripts/backup-cron.js` — NOT REVIEWED |
| **Recovery** | ❌ Not tested | No restore drills, no RTO/RPO defined |
| **Migration Safety** | ⚠️ 93 migrations | No rollback scripts, no staging verification |

### Critical Data Risks
| Risk | Likelihood | Impact |
|------|------------|--------|
| Backup script fails silently | Medium | Data loss unrecoverable |
| Migration applied out of order | Low | Schema corruption |
| RLS `current_setting` unset | High | Backend queries return empty |
| Ledger reconciliation drift | Medium | Silent reporting errors |

---

## 3. Security

| Area | Status | Evidence |
|------|--------|----------|
| **Tenant Isolation** | ⚠️ Partial | Org-scoping + RLS, but facility-level missing |
| **Authentication** | ✅ JWT + Firebase | HS256, refresh rotation, 2FA |
| **Authorisation** | ✅ RBAC | 5 roles, 40+ permissions |
| **Secure File Uploads** | ⚠️ Basic | Multer validation, no malware scan |
| **Secrets Management** | ⚠️ .env files | No vault, no rotation automation |
| **Encryption** | ✅ TLS + AES-256 | Secrets encrypted, DB at rest |
| **Security Testing** | ❌ Never | No pen test, SAST, DAST, fuzzing |
| **Dependency Vulnerabilities** | ❌ Unknown | `npm audit` never run |
| **CSP** | ✅ Nonce-based | Strict, but `unsafe-inline` for styles |

### Security Debt
- **Facility access control** — any org member sees all facilities
- **Market-based factors frontend-only** — no server validation
- **RLS backend setting unverified** — may cause silent failures
- **No security headers on SSE endpoint** — `/api/emissions/stream`

---

## 4. Deployment

| Area | Status | Evidence |
|------|--------|----------|
| **Environment Separation** | ⚠️ Partial | `.env`, `.env.production.template`, `.env.test` — but no staging |
| **Environment Variables** | ✅ Documented | `REQUIRED_ENV`, `OPTIONAL_ENV` in `server.js` |
| **Build Process** | ⚠️ Manual | `npm run build` (frontend), `node server.js` (backend) |
| **Release Process** | ❌ Undocumented | No CI/CD pipeline visible |
| **Database Migration Process** | ❌ Manual | `migrate.js` script, no version tracking in CI |
| **Rollback Procedure** | ❌ None | No migration down scripts, no DB snapshot restore |
| **Hosting Config** | ⚠️ Docker | `docker-compose.yml`, `Dockerfile` — not verified |
| **Domain & TLS** | ⚠️ Vercel + custom | `FRONTEND_URL` in env, not verified |
| **Monitoring** | ✅ Sentry + metrics | `/metrics` Prometheus, Sentry errors |
| **Alerting** | ⚠️ Basic | Sentry alerts, console.warn for pool pressure |

### Deployment Blockers
1. **No CI/CD** — manual deploy only
2. **No staging environment** — deploy straight to production
3. **No migration rollback** — failed migration = manual fix
4. **No blue/green or canary** — all-or-nothing deploy
4. **Docker not verified** — `docker-compose.yml` exists but untested

---

## 5. Observability

| Area | Status | Evidence |
|------|--------|----------|
| **Application Logs** | ✅ Structured | Request/response with requestId, duration, status |
| **Error Tracking** | ✅ Sentry | Initialized if `SENTRY_DSN` set |
| **API Performance** | ✅ `/metrics` | Prometheus: latency, DB pool, request rates |
| **Database Monitoring** | ✅ Pool health | 10s interval, logs at 80% utilisation |
| **Background Jobs** | ✅ Cron logging | Each cron logs start/complete/errors |
| **Import Failure Monitoring** | ⚠️ Partial | `file_ingestion_jobs` status, no alerting |
| **AI Service Monitoring** | ❌ None | No metrics on extraction latency, cost, errors |
| **Audit Logs** | ✅ Comprehensive | `audit_log`, `ghg_ledger`, `kyc_events` |

### Observability Gaps
| Gap | Impact |
|-----|--------|
| No distributed tracing (OpenTelemetry init but not used) | Can't trace request across services |
| No business metric alerts (e.g., "no emissions posted 24h") | Silent data pipeline failures |
| No AI cost tracking | Budget overrun risk |
| No frontend error tracking | Sentry only on backend |

---

## 6. Business Continuity

| Area | Status | Evidence |
|------|--------|----------|
| **Backup Frequency** | Daily | 2:30 AM IST cron |
| **Backup Retention** | ❌ Unknown | Not documented |
| **Restore Testing** | ❌ Never | No drills |
| **Disaster Recovery** | ❌ None | No DR plan, no secondary region |
| **Incident Response** | ❌ None | Only secret rotation runbook |
| **Data Recovery Objectives** | ❌ Undefined | No RPO/RTO |

### Continuity Risks
| Scenario | Current Capability | Gap |
|----------|-------------------|-----|
| Primary DB failure | None | No read replica failover tested |
| Region outage | None | Single region (Supabase) |
| Ransomware on DB | Daily backup | 24h RPO, no restore test |
| Credential leak | Manual rotation | Hours to rotate all secrets |
| Failed deployment | Manual rollback | Hours to recover |

---

## 7. Operational Readiness

| Area | Status | Evidence |
|------|--------|----------|
| **Customer Onboarding** | ⚠️ Partial | Signup → KYC → Plan → Org create — automated |
| **User Documentation** | ❌ None | No user guides, API docs, admin manuals |
| **Admin Documentation** | ❌ None | No runbooks except secret rotation |
| **Data Import Instructions** | ❌ None | CSV template exists but no guide |
| **Emission Factor Documentation** | ❌ None | Factors in DB only, no source doc |
| **Support Workflow** | ✅ SupportWidget | In-app tickets, email queue |
| **Customer Data Export** | ✅ CSV/Excel/PDF | GHGLedger export, ReportPDF |
| **Data Deletion Process** | ✅ DataRetentionService | GDPR/DPDP scheduled deletions |

### Operational Blockers for Production
1. **Zero documentation** — customers cannot self-serve
2. **No factor documentation** — auditors cannot verify sources
3. **No runbooks** — ops team cannot operate
4. **No SLA** — no availability commitments

---

## 8. Carbon Accounting Integrity (Production)

| Requirement | Implementation | Production Ready? |
|-------------|----------------|-------------------|
| Recognised methodology | GHG Protocol, ISO 14064, BRSR, PAT, CCTS | ✅ |
| Factor provenance | Source, version, URL, publisher, GWP basis | ✅ |
| Calculation reproducibility | Idempotency keys, version pinning, hashes | ✅ |
| GWP basis | IPCC AR6 (mostly), AR4 for some | ⚠️ Mixed |
| Reporting boundary | Org + consolidation approach | ✅ Schema only |
| Data quality classifications | MEASURED/ESTIMATED/DERIVED/ASSUMED | ✅ Engine only |
| Supporting evidence | File upload, AI provenance, lineage | ⚠️ Partial |
| Independent calculation validation | **NO** — no reference tests | ❌ |
| Version-controlled reporting | PDF metadata + audit hash | ✅ |

### Integrity Risks in Production
| Risk | Mitigation |
|------|------------|
| Factor version drift | `factor_version_id` pinning in ledger |
| Silent recalculation | `SUPERSEDED` chain + reconciliation view |
| Scope misclassification | Factor `ghg_scope` enforced |
| Duplicate emissions | `uc_emission_user_date_activity_qty` constraint |
| Boundary changes | `organizations.consolidation_approach_id` + periods |

---

## 9. Release Blocker Summary

| Blocker | Category | Effort | Required for Pilot? |
|---------|----------|--------|---------------------|
| **Main emissions router disabled** | Critical | 1 day | YES |
| **No test environment** | Critical | 1 week | YES |
| **No CI/CD pipeline** | High | 1 week | YES |
| **No staging environment** | High | 1 week | YES |
| **RLS `current_setting` unverified** | High | 2 days | YES |
| **Facility access control missing** | High | 1 week | YES |
| **Market-based Scope 2 backend missing** | High | 1 week | For corporate pilot |
| **No penetration testing** | High | 2 weeks | Before launch |
| **No documentation** | Medium | 2 weeks | YES |
| **No migration rollback** | Medium | 1 week | YES |
| **Backup/restore untested** | Medium | 1 week | YES |
| **No incident response plan** | Medium | 1 week | YES |
| **AI cost controls missing** | Medium | 1 week | If AI used |
| **Frontend/backend factor mismatch** | Low | 2 days | YES |
| **Reconciliation not scheduled** | Low | 1 day | YES |

---

## 10. Recommended Deployment Sequence

### Phase 0: Foundation (Week 1-2)
1. Provision isolated test Supabase project
2. Set up CI/CD (GitHub Actions → test → build → deploy staging)
3. Create staging environment with test data
4. Verify `server.js` starts cleanly in staging
5. Run full test suite against staging DB

### Phase 1: Core Fixes (Week 2-3)
1. Enable `/api/emissions` router in `server.js`
2. Verify RLS `current_user_id` set on all requests
3. Implement facility-level RBAC
4. Fix frontend/backend factor unit alignment
5. Add reconciliation cron (daily)

### Phase 2: Security Hardening (Week 3-4)
1. Run `npm audit` + fix critical vulns
2. Schedule external penetration test
3. Implement secret rotation (Vault/AWS Secrets Manager)
4. Add malware scanning to file uploads
5. Document incident response runbook

### Phase 3: Operational Readiness (Week 4-5)
1. Write user guide (onboarding, data entry, imports)
2. Write admin guide (user mgmt, billing, reports)
3. Document emission factors with sources
4. Create CSV import template + guide
5. Define SLA + support tiers

### Phase 4: Pilot Launch (Week 5-6)
1. Onboard 2-3 design partners (manufacturing + corporate)
2. Weekly reconciliation review
3. Collect feedback, iterate
4. Load test with realistic data volumes
5. Go/No-Go for commercial launch

---

## 11. Go/No-Go Criteria for Controlled Pilot (30 June 2027)

| Criterion | Target | Current |
|-----------|--------|---------|
| All P0/P1 blockers resolved | 100% | ~40% |
| Test suite passing (staging) | >95% | ~60% |
| Penetration test clean | Critical only | Not done |
| Documentation complete | User + Admin | 0% |
| Backup restore tested | Successful | Not done |
| Incident response drill | Completed | Not done |
| Factor documentation published | All seeded factors | 0% |
| SLA defined | 99.5% uptime | Not defined |

**Verdict:** **NOT READY** for pilot today. **Estimated 6-8 weeks** to pilot readiness with dedicated team.

---

*End of Production Readiness Assessment*