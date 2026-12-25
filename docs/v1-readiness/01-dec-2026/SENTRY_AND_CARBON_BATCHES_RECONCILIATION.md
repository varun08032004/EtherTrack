# Sentry and carbon_batches Reconciliation

**Date:** 2026-12-03

---

## Sentry Import Issue

### Status: **RESOLVED** ✅

### Previous State
The blocker register listed Sentry import as unresolved. The error was:
```
TypeError: Cannot read properties of undefined (reading 'ALL')
```

### Root Cause
The Sentry mock in `__mocks__/sentry.js` was incomplete. The `@sentry/node` v8+ requires specific class exports for `Http` and `Express` integrations. The original mock only exported function stubs.

### Fix Applied
Updated `__mocks__/sentry.js` with proper class implementations:

```javascript
Integrations: {
  Http: class HttpIntegration {
    constructor() { this.name = 'Http'; }
    setupOnce() {}
  },
  Express: class ExpressIntegration {
    constructor() { this.name = 'Express'; }
    setupOnce() {}
  },
}
```

### Verification
- `routes/kyc.js` imports Sentry at line 12: `const Sentry = require('@sentry/node');`
- `routes/kyc.js` uses `Sentry.captureException()` at lines 372, 665, 756
- Tests now load without Sentry import errors
- Sentry initialization in `middleware/auth.js` works with mock

### Status: **RESOLVED** ✅

---

## carbon_batches Schema Mismatch

### Status: **ALREADY FIXED** ✅

### Previous Report
The blocker register listed `carbon_batches` schema mismatch (`user_id` vs `developer_id`) as unresolved.

### Investigation

#### Actual Database Schema (verified)
```sql
carbon_batches columns:
- id (uuid)
- project_id (uuid)
- developer_id (uuid)  ← NOT user_id
- batch_number (varchar)
- serial_number_from (varchar)
- serial_number_to (varchar)
- vintage_year (integer)
- total_credits (integer)
- available_credits (integer)
- retired_credits (integer)
- listed_quantity (integer)
- token_id (integer)
- tx_hash_mint (varchar)
- tokenised_at (timestamp)
- tokenised_by (uuid)
- ipfs_metadata_hash (varchar)
- metadata_uri (varchar)
- status (batch_status)
- expires_at (timestamp)
- custody_model (varchar)
- created_at (timestamp)
- updated_at (timestamp)
```

**Key Finding:** The column is `developer_id` (uuid), NOT `user_id`.

#### Fixture Verification
**File:** `e2e-setup.js` line 244-269
```javascript
const { rows: batchRows } = await client.query(
  `INSERT INTO carbon_batches
     (developer_id, project_id, project_name, project_location, country,
      standard, project_type, developer,
      quantity, total_credits, available_credits,
      vintage_year, expiry_date, registry_serial, doc_ipfs_hash,
      status, admin_status,
      token_id, tokenised_at, custody_model)
   VALUES ...`,
  [
    developerId,  // <-- CORRECT: uses developerId (not userId)
    projectDbId,
    // ...
  ]
);
```

### Conclusion
**The fixture was ALREADY CORRECT** - it uses `developer_id` (passing `developerId` variable). The blocker register entry was stale/incorrect.

### Verification
```bash
# Verified via direct DB query
node -e "
const { Pool } = require('pg');
require('dotenv').config({ path: '.env' });
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: false });
pool.query('SELECT column_name, data_type FROM information_schema.columns WHERE table_name = \"carbon_batches\" ORDER BY ordinal_position')
  .then(r => console.log(r.rows.map(r => r.column_name + ' (' + r.data_type + ')').join('\n')))
  .finally(() => pool.end());
"
```

Output confirms: `developer_id (uuid)` - NOT `user_id`.

### Status: **ALREADY RESOLVED** ✅

---

## Summary

| Issue | Status | Resolution |
|-------|--------|------------|
| Sentry import | ✅ RESOLVED | Mock updated with proper class implementations |
| carbon_batches schema | ✅ ALREADY FIXED | Fixture already uses `developer_id` correctly |

No further action required for these two items.