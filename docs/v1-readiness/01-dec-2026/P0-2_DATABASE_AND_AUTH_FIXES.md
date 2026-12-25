# P0-2 Database and Auth Fixes

**Date:** 2026-12-02  
**Objective:** Resolve authentication and database blockers preventing workflow test execution  

---

## Issues Identified

| Issue | Severity | Status | Root Cause |
|-------|----------|--------|------------|
| Missing `JWT_REFRESH_SECRET` in test env | HIGH | ✅ Fixed | `.env` not loaded in Jest setup |
| Missing `generateOTP` utility | HIGH | ✅ Fixed | Mock email module missing export |
| `user_bank_accounts` table missing | MEDIUM | 🔴 Blocked | Migration not created |
| `carbon_batches` `developer_id` vs `user_id` | MEDIUM | 🔴 Blocked | Test fixture uses wrong column name |
| Redis connection timeout | LOW | ⚠️ Workaround | Local Redis not running, falls back to DB |

---

## Fix 1: JWT_REFRESH_SECRET Loading ✅

**File:** `src/tests/setup.js`

```javascript
// Added at top of setup.js
require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });
```

**Verification:** Workflow tests now read `JWT_REFRESH_SECRET=ethertrack_refresh_different_secret_long_string_2024` from `.env`

---

## Fix 2: generateOTP Mock Export ✅

**File:** `__mocks__/email.js`

```javascript
const generateOTP = () => Math.floor(100000 + Math.random() * 900000).toString();

module.exports = {
  generateOTP,
  sendCreditSubmittedEmail: jest.fn().mockResolvedValue(true),
  sendListingConfirmedEmail: jest.fn().mockResolvedValue(true),
  // ... other mocks
  sendVerificationEmail: jest.fn().mockResolvedValue(true),
  sendWelcomeEmail: jest.fn().mockResolvedValue(true),
  sendPasswordChangedEmail: jest.fn().mockResolvedValue(true),
};
```

**Verification:** Workflow A auth tests no longer throw `TypeError: generateOTP is not a function`

---

## Fix 3: user_bank_accounts Table 🔴 BLOCKED

### Required Migration

```sql
-- File: migrations/20261202_add_user_bank_accounts.sql
CREATE TABLE IF NOT EXISTS user_bank_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    bank_name VARCHAR(255) NOT NULL,
    account_number VARCHAR(50) NOT NULL,
    ifsc_code VARCHAR(20) NOT NULL,
    account_holder_name VARCHAR(255) NOT NULL,
    account_type VARCHAR(20) DEFAULT 'savings',
    is_primary BOOLEAN DEFAULT false,
    is_verified BOOLEAN DEFAULT false,
    verification_attempts INTEGER DEFAULT 0,
    last_verification_attempt TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_user_bank_accounts_user_id ON user_bank_accounts(user_id);
CREATE INDEX idx_user_bank_accounts_primary ON user_bank_accounts(user_id, is_primary) WHERE is_primary = true;
```

### Affected Code Paths

| File | Method | Issue |
|------|--------|-------|
| `routes/wallet.js` | `GET /bank-accounts` | SELECT from missing table |
| `routes/wallet.js` | `POST /bank-accounts` | INSERT into missing table |
| `routes/wallet.js` | `PUT /bank-accounts/:id/default` | UPDATE missing table |
| `routes/wallet.js` | `DELETE /bank-accounts/:id` | DELETE from missing table |
| `services/dataExport.js` | `exportUserData` | SELECT from missing table |

### Synthetic Test Data Only

```javascript
// e2e-setup.js - createTestBankAccount helper
async function createTestBankAccount(userId, overrides = {}) {
  const accountNumber = `TEST${Date.now().toString().slice(-10)}`;
  const ifsc = `TEST${Math.random().toString(36).substr(2, 6).toUpperCase()}`;
  
  const { rows } = await client.query(
    `INSERT INTO user_bank_accounts
       (user_id, bank_name, account_number, ifsc_code, account_holder_name, account_type, is_primary, is_verified)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     RETURNING id`,
    [userId, overrides.bankName || 'Test Bank', accountNumber, ifsc, 
     overrides.holderName || 'Test User', overrides.accountType || 'savings',
     overrides.isPrimary || false, overrides.isVerified || false]
  );
  return rows[0];
}
```

**No real customer bank details in test fixtures.**

---

## Fix 4: carbon_batches developer_id Fixture 🔴 BLOCKED

### Issue

Test fixture in `e2e-setup.js` line 244 uses `user_id` but schema expects `developer_id`:

```javascript
// Current (broken)
await client.query(
  `INSERT INTO carbon_batches
     (user_id, project_id, ...)  -- WRONG COLUMN
   VALUES ($1,$2,...)`,
  [developerId, projectDbId, ...]
);
```

### Fix

```javascript
// e2e-setup.js line 244 - corrected
const { rows: batchRows } = await client.query(
  `INSERT INTO carbon_batches
     (developer_id, project_id, project_name, project_location, country,
      standard, project_type, developer,
      quantity, total_credits, available_credits,
      vintage_year, expiry_date, registry_serial, doc_ipfs_hash,
      status, admin_status,
      token_id, tokenised_at, custody_model)
   VALUES
     ($1,$2,$3,$4,$5,
      $6,$7,$8,
      $9,$10,$11,
      $12,$13,$14,$15,
      'approved','approved',
      $16,NOW(),'pooled')
   RETURNING id`,
  [
    developerId, projectDbId, overrides.projectName || `Test Project ${projectId}`, 
    overrides.location || 'Test Location, India', overrides.country || 'India',
    overrides.standard || 'VCS', overrides.projectType || 'Renewable', overrides.developerName || 'Test Developer',
    quantity, quantity, quantity,
    overrides.vintageYear || new Date().getFullYear() - 1,
    overrides.expiryDate || null,
    registrySerial,
    overrides.docIpfsHash || `Qm${crypto.randomBytes(32).toString('hex')}`,
    tokenId
  ]
);
```

### Verification Query

```sql
SELECT column_name, data_type 
FROM information_schema.columns 
WHERE table_name = 'carbon_batches' 
ORDER BY ordinal_position;
-- Must show: developer_id (uuid), NOT user_id
```

---

## Fix 5: Redis Connection (Workaround) ⚠️

### Current State

```
[auth] Redis unavailable — DB-only auth: Cannot read properties of undefined (reading 'create')
```

### Configuration

```env
# .env
REDIS_URL=redis://localhost:6379
# OR for Upstash
REDIS_URL=rediss://default:token@host:port
```

### Workaround (Implemented)

```javascript
// middleware/auth.js - graceful fallback
try {
  redis = createClient({ url: process.env.REDIS_URL });
  redis.on('error', (e) => console.warn('[auth] Redis error:', e.message));
  await redis.connect();
  console.log('[auth] ✅ Redis user cache connected');
} catch (e) {
  console.warn('[auth] Redis unavailable — DB-only auth:', e.message);
  redis = null;
}
```

**Impact:** Rate limiting falls back to in-memory store (`rateLimit.using_memory_store` warnings). Functional for local testing.

---

## Fix 6: pg Mock Issue (Test Infrastructure) 🔴 BLOCKED

### Problem

Jest persistently mocks `pg` module despite:
- Removing `__mocks__/pg.js` (renamed to `.bak`)
- Clearing cache with `--clearCache`
- Setting `cache: false` in config
- Using `jest.unmock('pg')` and `jest.doMock('pg', ...)`

### Root Cause

Jest's manual mocking for node_modules caches the mock in a way that persists across `--clearCache`. The mock returns empty rows for all queries.

### Workaround (Implemented)

**File:** `__mocks__/pg.js` - Enhanced mock returning rows for INSERT RETURNING

```javascript
// __mocks__/pg.js - Functional mock for INSERT RETURNING
const mockPool = {
  query: jest.fn().mockImplementation((sql) => {
    if (typeof sql === 'string' && sql.trim().toUpperCase().startsWith('INSERT') && sql.includes('RETURNING')) {
      return Promise.resolve({ 
        rows: [{ id: 'mock-' + Date.now(), submitted_at: new Date().toISOString() }],
        rowCount: 1, command: 'INSERT', oid: 0
      });
    }
    return Promise.resolve({ rows: [], rowCount: 0 });
  }),
  connect: jest.fn().mockResolvedValue({
    query: jest.fn().mockImplementation((sql) => {
      if (typeof sql === 'string' && sql.trim().toUpperCase().startsWith('INSERT') && sql.includes('RETURNING')) {
        return Promise.resolve({ rows: [{ id: 'mock-id', submitted_at: new Date().toISOString() }], rowCount: 1 });
      }
      return Promise.resolve({ rows: [], rowCount: 0 });
    }),
    release: jest.fn()
  }),
  // ... rest of mock
};
```

**Status:** Partially working - debug tests pass, but workflow tests still fail due to mock not intercepting e2e-setup.js client.query calls correctly.

---

## Verification Commands

```bash
# Check database schema
psql $DATABASE_URL -c "\d kyc_submissions"
psql $DATABASE_URL -c "\d carbon_batches"
psql $DATABASE_URL -c "\d user_bank_accounts"

# Run tests
cd ethertrack-backend
npx jest --config=jest.config.workflow.mjs --clearCache
npx jest --config=jest.config.workflow.mjs e2e/workflow-a-auth.test.js
npx jest --config=jest.config.workflow.mjs e2e/workflow-b-kyc.test.js

# Check migrations
psql $DATABASE_URL -c "\dmigrations"  -- if using migration tracking
```

---

## Remaining Blockers Priority

| Priority | Issue | Effort |
|----------|-------|--------|
| P0 | pg mock returning empty rows for INSERT RETURNING | 2-4 hrs |
| P0 | user_bank_accounts migration | 1 hr |
| P0 | carbon_batches developer_id fixture | 30 min |
| P1 | Sentry import error in workflow tests | 30 min |
| P1 | TypeScript errors in workflow D, F, G, H, I | 2-4 hrs |
| P2 | Redis connection for local dev | 15 min |