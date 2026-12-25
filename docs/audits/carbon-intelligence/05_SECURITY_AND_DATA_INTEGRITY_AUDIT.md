# Security and Data Integrity Audit

**Audit Date:** 1 December 2026  
**Product:** EtherTrack Carbon Intelligence  
**Phase:** 5 — Security and Data Integrity Audit

---

## 1. Authentication Security

### 1.1 Token Management

| Aspect | Implementation | Assessment |
|--------|----------------|------------|
| Access Token | JWT HS256, `JWT_SECRET` env var | ✅ Standard |
| Refresh Token | JWT, `JWT_REFRESH_SECRET`, stored in `refresh_tokens` table | ✅ Rotation supported |
| Token Expiry | Access: 15min (assumed), Refresh: 7 days (assumed) | ⚠️ NOT VERIFIED in code |
| Cookie Storage | `et_access` (HttpOnly, Secure, SameSite=Lax/None), `et_refresh` | ✅ |
| Firebase Fallback | `firebase-admin` `verifyIdToken()` for Firebase auth | ✅ |
| 2FA | TOTP with encrypted secret (`TOTP_ENCRYPTION_KEY`) | ✅ `auth2fa.js` |

### 1.2 Session Security

| Feature | Implementation |
|---------|----------------|
| Session Tracking | `user_sessions` table with browser, OS, device, IP, `is_current` |
| Concurrent Sessions | No enforced limit (configurable via `max_sessions`?) |
| Session Invalidation | `logout` → delete refresh token, clear cookies, `auth:logout` event |
| Session Expiry | `last_active_at` updated per request, cleanup cron? |

### 1.3 Password & OTP Security

| Feature | Implementation |
|---------|----------------|
| Password Hash | **NOT VERIFIED** — assumed bcrypt/scrypt, no code found |
| Email OTP | 6-digit, 10-min expiry, `otp_attempts` counter (max 5?) |
| OTP Rate Limit | `/api/auth/resend-otp`: 5/hr per IP |
| Brute Force Protection | `/api/auth/login`: 20/15min, `/api/auth/register`: 10/hr |

---

## 2. Authorisation & Access Control

### 2.1 RBAC Model

| Role | Level | Scope | Key Permissions |
|------|-------|-------|-----------------|
| Platform Admin | 100 | Global | All + `platform:admin` |
| Org Owner | 100 | Org | All org permissions + billing, delete org |
| Admin | 80 | Org | Team, credits, emissions write, reports |
| Manager | 60 | Org | Emissions read/write, portfolio, exports |
| Auditor | 40 | Org | Read + exports + verify reports |
| Viewer | 20 | Org | Read-only |

### 2.2 Permission Enforcement Points

| Layer | Implementation |
|-------|----------------|
| Frontend | `PlanGate` (plan), `KYCGate` (KYC), `rbac.js` context `hasPermission()` |
| API Middleware | `requirePlan('growth')`, `requireRole(...)`, `requirePermission(...)` |
| Route Handlers | `canAccessEmissions(req, action)` — org vs individual scoping |
| Database | RLS policies on all tables |

### 2.3 Organisation Scoping

**Critical Mechanism:** `emissions.js:73-86`
```javascript
function ledgerScope(req, paramIndex = 1) {
  if (req.user.org_id) {
    return { clause: `org_id = $${paramIndex}`, value: req.user.org_id };
  }
  return { clause: `user_id = $${paramIndex}`, value: req.user.id };
}
```

**Applied to:**
- `GET /api/emissions/activities` — line 313
- `POST /api/emissions/log` — via `ManualEntryAdapter` context
- `POST /api/emissions/bulk` — line 538
- `DELETE /api/emissions/activities/:id` — line 641
- `GET /api/emissions/summary` — line 920

**Gap:** No facility-level scoping — any org member sees all facilities.

### 2.4 Cross-Tenant Isolation Test Vectors

| Attack | Vector | Defense | Status |
|--------|--------|---------|--------|
| Org ID injection | `GET /api/emissions/activities?orgId=OTHER` | `assertOrgMember` validates membership | ✅ |
| JWT `org_id` tampering | Modify token payload | Signature validation fails | ✅ |
| Direct DB access | `SELECT * FROM ghg_ledger WHERE organization_id=X` | RLS: `current_setting('app.current_user_id')` | ⚠️ Backend sets, but direct DB bypasses |
| Facility data leak | `GET /api/emissions/activities?facilityId=OTHER` | No facility-level check | ❌ |
| User ID injection | `POST /api/emissions/log` with `userId=OTHER` | `req.user.id` from auth, not body | ✅ |

---

## 3. API Security

### 3.1 Security Headers (Helmet)

```javascript
// server.js:442-479
contentSecurityPolicy: {
  defaultSrc: ["'self'"],
  scriptSrc: ["'self'", `'nonce-${res.locals.cspNonce}'`],
  styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
  fontSrc: ["'self'", 'https://fonts.gstatic.com'],
  connectSrc: ["'self'", 'wss:', 'https://api.coingecko.com', ...],
  frameSrc: ['https://api.razorpay.com', ...],
  imgSrc: ["'self'", 'data:', 'blob:', 'https://gateway.pinata.cloud'],
  objectSrc: ["'none'"],
  frameAncestors: ["'none'"],
  upgradeInsecureRequests: production only
},
hsts: production only (1 year, includeSubDomains, preload)
```

### 3.2 CSRF Protection

| Aspect | Implementation |
|--------|----------------|
| Token | 32-byte hex in `_csrf_secret` cookie (HttpOnly) + `XSRF-TOKEN` cookie (readable) |
| Validation | `X-CSRF-Token` header must match cookie |
| Skip: GET/HEAD/OPTIONS | Always allowed |
| Skip Exact | `/api/auth/firebase-sync`, `/api/auth/register`, `/api/auth/login`, `/api/auth/verify-email`, `/api/auth/resend-otp`, `/api/auth/refresh`, `/api/auth/csrf` |
| Skip Prefix | `/api/wallet/webhook`, `/api/subscription/webhook`, `/api/invoices`, `/api/kyc/stream`, `/api/erp`, `/api/ops-integration*`, `/health`, `/api/legal` |

### 3.3 Rate Limiting

| Endpoint | Limit | Window | Key |
|----------|-------|--------|-----|
| `/api/auth/login` | 20 | 15 min | IP |
| `/api/auth/register` | 10 | 1 hr | IP |
| `/api/auth/resend-otp` | 5 | 1 hr | IP |
| `/api/auth/*` | 100 | 15 min | IP |
| `/api/kyc/submit` | Custom | 1 hr | IP |
| `/api/emissions/log` | 30 | 1 min | IP |
| `/api/emissions/bulk` | 10 | 1 hr | IP |
| `/api/brsr/environmental` | 20 | 1 min | IP |
| `/api/erp/:erpId/pull` | 5 | 1 hr | IP |

### 3.4 Input Validation

| Layer | Implementation |
|-------|----------------|
| Frontend | React controlled components, MUI validation |
| Backend Route | `sanitiseText()`, `safeInt()`, `safeFloat()`, `safeYear()`, `safeDate()`, `safeUUID()` |
| Service | `ActivityNormalizationEngine` validates activity data |
| Database | Check constraints, FK, NOT NULL, enums |

**Sanitisation Example (`emissions.js:119`):**
```javascript
const sanitiseText = (val, maxLen = 500) =>
  String(val || '')
    .replace(/<[^>]*>/g, '')
    .replace(/['"`;\\]/g, '')
    .trim()
    .slice(0, maxLen);
```

### 3.5 File Upload Security

| Check | Implementation |
|-------|----------------|
| Multer Config | 50MB limit, 1 file, mime whitelist (CSV, XLS, XLSX) |
| Extension Check | `.csv`, `.xls`, `.xlsx` |
| Storage | Memory buffer (not disk) — `file.buffer` |
| Processing | Streaming parse (csvParser, excelParser) — no temp files |
| Malware Scan | **NOT IMPLEMENTED** |

---

## 4. Database Security

### 4.1 Row-Level Security (RLS)

**Enabled On:** `trades`, `wallet_transactions`, `platform_fees`, `credit_ledger_entries`, `credit_ledger_balances`, `pending_chain_logs`, `carbon_batches`, `organizations`, `business_units`, `facilities`, `emission_factors`, `ghg_ledger`, `brsr_metrics`, `value_chain_partners`, etc.

**Policy Pattern:**
```sql
-- User-scoped (individual)
CREATE POLICY user_select ON table
  FOR SELECT USING (auth.uid() = user_id);

-- Org-scoped (business)
CREATE POLICY org_select ON table
  FOR SELECT USING (
    organization_id IN (
      SELECT org_id FROM org_members WHERE user_id = auth.uid() AND status = 'active'
    )
  );

-- Backend service (bypass)
CREATE POLICY backend_all ON table
  FOR ALL USING (current_setting('app.current_user_id', true) IS NOT NULL);
```

**Critical Gap:** Backend uses `current_setting('app.current_user_id')` but **NOT VERIFIED** that this is set on every DB connection. If unset, backend policies deny access.

### 4.2 SQL Injection Prevention

| Layer | Protection |
|-------|------------|
| Query Builder | None — raw SQL via `pg` parameterized queries |
| Parameterization | All queries use `$1, $2` placeholders — **verified in code review** |
| Dynamic SQL | Only in migration functions (DDL), not runtime |
| ORM | None |

### 4.3 Data Encryption

| Data | At Rest | In Transit |
|------|---------|------------|
| Passwords | Hash (assumed bcrypt) | TLS 1.2+ |
| TOTP Secrets | AES-256 (`TOTP_ENCRYPTION_KEY`) | TLS |
| ERP Credentials | AES-256 (`ERP_CREDS_KEY`) | TLS |
| PII (Aadhaar, PAN) | Hash (SHA-256) in `kyc_submissions` | TLS |
| Database | Supabase managed (AWS RDS encryption) | TLS |
| File Storage | IPFS (public) / Pinata (private) | HTTPS |

### 4.4 Secrets Management

| Secret | Storage | Rotation |
|--------|---------|----------|
| `JWT_SECRET` | `.env` | Manual |
| `JWT_REFRESH_SECRET` | `.env` | Manual |
| `COOKIE_SECRET` | `.env` | Manual |
| `TOTP_ENCRYPTION_KEY` | `.env` | Manual |
| `ERP_CREDS_KEY` | `.env` | Manual |
| `RAZORPAY_KEY_SECRET` | `.env` | Manual |
| `PINATA_SECRET_KEY` | `.env` | Manual |
| `CHAIN_SIGNER_PRIVATE_KEY` | `.env` | Manual |
| `DATABASE_URL` | `.env` | Supabase rotation |
| `REDIS_URL` | `.env` | Manual |

**No automated rotation** — `PRODUCTION_SECRET_ROTATION_RUNBOOK.md` exists but manual.

---

## 5. Data Integrity

### 5.1 GHG Ledger Immutability

**Trigger:** `prevent_ghg_ledger_mutation()` (Migration 060)

| Protection | Details |
|------------|---------|
| Field Locking | 50+ fields immutable when `state = 'POSTED'` |
| State Transitions | `POSTED → REVERSED` (requires `reversal_reason`), `POSTED → SUPERSEDED` (requires `supersession_reason`) |
| Terminal States | `REVERSED`, `SUPERSEDED` cannot change |
| Deletion | Blocked entirely |
| Lineage | `reversed_by`, `superseded_by` FK to `ghg_ledger` |

### 5.2 Calculation Integrity

| Hash | Algorithm | Input |
|------|-----------|-------|
| `inputHash` | SHA-256 | Normalized activity data + factor + methodology + formula + qualityTier |
| `calculationHash` | SHA-256 | `inputHash` + calculated value + engine version |
| `provenanceHash` | SHA-256 | Full `CalculationProvenance` object |

**Service:** `HashService` in `calculationEngine/hashService.ts`

### 5.3 Idempotency

| Layer | Mechanism |
|-------|-----------|
| API | `Idempotency-Key` header → `emission_calculations.idempotency_key` unique index |
| Ingestion | `file_ingestion_jobs.idempotency_key` |
| Payments | `subscription_payments.idempotency_key` |
| Trades | `trades.idempotency_key` (where status='completed') |
| KYC | `kyc_idempotency_keys` table (24hr TTL) |

### 5.4 Duplicate Prevention

| Table | Constraint |
|-------|------------|
| `emission_activities` | `uc_emission_user_date_activity_qty` (user, date, activity, quantity) |
| `ghg_ledger` | `calculation_id` FK + `state='POSTED'` check in `post_calculation_to_ghg_ledger` |
| `carbon_batches` | `batch_number` unique, `token_id` unique |
| `trades` | `idempotency_key` unique where completed |
| `subscription_payments` | `idempotency_key, user_id` unique |

### 5.5 Referential Integrity

| FK | ON DELETE | Tables |
|----|-----------|--------|
| `org_id` → `organizations` | CASCADE | `business_units`, `facilities`, `org_members`, `ghg_ledger` |
| `bu_id` → `business_units` | SET NULL | `facilities`, `org_members` |
| `facility_id` → `facilities` | SET NULL | `ghg_ledger`, `emission_sources` |
| `calculation_id` → `emission_calculations` | RESTRICT | `ghg_ledger` |
| `factor_version_id` → `emission_factor_versions` | RESTRICT | `ghg_ledger`, `emission_calculations` |

---

## 6. Audit Trail

### 6.1 Audit Log Tables

| Table | Purpose | Fields |
|-------|---------|--------|
| `audit_log` | General user actions | `user_id`, `action`, `entity`, `entity_id`, `old_value`, `new_value`, `ip_address`, `user_agent` |
| `admin_audit_log` | Admin actions | `admin_id`, `action`, `target_user_id`, `details` |
| `kyc_events` | KYC state changes | `submission_id`, `actor_id`, `action`, `from_status`, `to_status`, `meta` |
| `profile_activity_log` | User profile changes | `user_id`, `action`, `meta`, `ip_hint` |

### 6.2 GHG Ledger as Audit Trail

The `ghg_ledger` **IS the authoritative audit trail** for emissions:
- Every posted calculation → immutable ledger entry
- Full provenance: source file/row, factor version, methodology, formula, engine version
- Correction lineage: `SUPERSEDED` chain with reasons
- Reversal lineage: `REVERSED` with reasons
- Hash verification: `inputHash`, `calculationHash`, `provenanceHash`

### 6.3 Blockchain Anchor (Optional)

| Feature | Implementation |
|---------|----------------|
| Chain Logger | `chainLogger.batchLogPending()` — hourly cron logs unlogged INR trades |
| Retry Queue | `pending_chain_logs` table with exponential backoff |
| Fee Sweep | Weekly cron sweeps platform fees to company bank |
| Scope | **Only INR trades** — not emissions data |

---

## 7. Backup & Recovery

### 7.1 Backup Cron

```javascript
// server.js:924-937
nodeCron.schedule('0 21 * * *', () => {  // 2:30 AM IST = 21:00 UTC
  const backupProcess = fork('./scripts/backup-cron.js');
}, { timezone: 'Asia/Kolkata' });
```

**Script:** `scripts/backup-cron.js` — **NOT REVIEWED** (not in provided files)

### 7.2 Data Retention (GDPR/DPDP)

```javascript
// server.js:939-954
nodeCron.schedule('30 21 * * *', async () => {
  const results = await dataRetention.processScheduledDeletions();
}, { timezone: 'Asia/Kolkata' });
```

**Service:** `services/dataRetention.js` — processes `deletion_schedules` table.

### 7.3 Recovery Testing

| Aspect | Status |
|--------|--------|
| Backup Frequency | Daily (2:30 AM IST) |
| Backup Retention | **NOT SPECIFIED** |
| Restore Testing | **NOT PERFORMED** |
| RPO (Recovery Point Objective) | 24 hours |
| RTO (Recovery Time Objective) | **NOT DEFINED** |
| Point-in-Time Recovery | Supabase PITR (if enabled) |

---

## 8. Vulnerability Assessment

### 8.1 Known Issues (Code Review)

| # | Vulnerability | Location | Severity |
|---|---------------|----------|----------|
| 1 | Facility-level access control missing | `emissions.js`, `rbac.js` | High |
| 2 | Market-based factors only in frontend | `EmissionTracking.js` vs DB | Medium |
| 3 | No malware scan on file upload | `emissions.js:731` | Medium |
| 4 | RLS `current_setting` not verified set | All RLS policies | High |
| 5 | Secrets in `.env` files (gitignored but present) | `.env`, `.env.example` | Medium |
| 6 | No automated secret rotation | `PRODUCTION_SECRET_ROTATION_RUNBOOK.md` manual | Low |
| 7 | Password hash algorithm not visible | `auth.js` — assumed bcrypt | Low |
| 8 | No CSP `report-uri` for violation reporting | `server.js:444` | Low |
| 9 | `unsafe-inline` in CSP styleSrc | `server.js:448` | Low |
| 10 | Debug/test files in production build | `ethertrack-backend/` root has 100+ test/debug files | Low |

### 8.2 Dependency Vulnerabilities

**NOT SCANNED** — requires `npm audit` on both backend and frontend.

**High-Risk Dependencies (Common):**
- `jsonwebtoken` — check for algorithm confusion
- `pg` — check for prototype pollution
- `multer` — check for path traversal
- `pdf-lib` / `puppeteer` — check for RCE
- `redis` — check for command injection

---

## 9. Compliance Readiness

| Standard | Requirement | Implementation Status |
|----------|-------------|----------------------|
| **ISO 27001** | Access control | ✅ RBAC, RLS |
| | Encryption | ✅ TLS, AES-256 for secrets |
| | Audit logging | ✅ `audit_log`, `ghg_ledger` |
| | Backup | ✅ Daily cron |
| | Incident response | ❌ No documented procedure |
| **SOC 2 Type II** | Security | ✅ Auth, authz, encryption |
| | Availability | ⚠️ No SLA, no HA config |
| | Confidentiality | ✅ RLS, tenant isolation |
| | Processing Integrity | ✅ Idempotency, immutability |
| | Privacy | ⚠️ DPDP retention, no DPIA |
| **GDPR** | Data subject rights | ✅ DSAR routes (`/api/compliance/dsar`) |
| | Right to erasure | ✅ `DataRetentionService` |
| | Data portability | ✅ CSV/Excel/PDF export |
| | DPIA | ❌ Not documented |
| **DPDP (India)** | Consent | ✅ `legal_documents` + consent tracking |
| | Data localization | ⚠️ Supabase region? |
| | Breach notification | ❌ No procedure |
| **SEBI BRSR** | Data accuracy | ✅ Immutable ledger, provenance |
| | Assurance readiness | ⚠️ No independent verification workflow |

---

## 10. Penetration Testing Status

| Test | Last Run | Status |
|------|----------|--------|
| External Pen Test | Never | ❌ |
| Internal Pen Test | Never | ❌ |
| Dependency Scan | Never | ❌ |
| SAST/DAST | Never | ❌ |
| API Fuzzing | Never | ❌ |
| Business Logic Test | Never | ❌ |

---

## 11. Incident Response Readiness

| Capability | Status |
|------------|--------|
| Logging Aggregation | Sentry (errors), custom logger (requests) |
| Alerting | Sentry alerts, console.warn for pool pressure |
| Runbook | `PRODUCTION_SECRET_ROTATION_RUNBOOK.md` only |
| War Room | No |
| Forensic Readiness | `audit_log`, `ghg_ledger` provide evidence |
| Customer Notification | Email service (Resend) available |

---

## 12. Summary: Critical Security Gaps

| Priority | Gap | Remediation |
|----------|-----|-------------|
| **P0** | Facility-level access control | Add `facility_members` table + RBAC permission `emissions:facility` |
| **P0** | RLS `current_setting` verification | Add middleware to set `app.current_user_id` on every request |
| **P1** | Market-based Scope 2 backend support | Add `contractual_instruments` table + validation |
| **P1** | File upload malware scanning | Integrate ClamAV or cloud scanner |
| **P1** | Automated secret rotation | Implement HashiCorp Vault or AWS Secrets Manager |
| **P2** | Penetration testing | Schedule annual external + quarterly internal |
| **P2** | Incident response runbook | Document for: data breach, credential leak, DB corruption |
| **P3** | CSP `report-uri` | Add `/api/security/csp-report` endpoint |
| **P3** | Remove `unsafe-inline` | Use nonces for all inline styles |
| **P3** | Clean debug files | Move to separate repo or `.gitignore` |

---

*End of Security and Data Integrity Audit*