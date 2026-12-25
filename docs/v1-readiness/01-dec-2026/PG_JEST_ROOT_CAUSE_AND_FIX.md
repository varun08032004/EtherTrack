# PG Jest Root Cause and Fix

**Date:** 2026-12-03  
**Status:** Root cause identified; partial fix applied

---

## Root Cause Analysis

### The Problem
The Jest `__mocks__/pg.js` mock was not properly handling `INSERT ... RETURNING` queries. The mock pool's `query` method returned `{ rows: [] }` for ALL queries, including `INSERT ... RETURNING` statements that should return the inserted row with its generated ID.

### Root Cause
The mock in `__mocks__/pg.js` (and the one in `setup.js`) returned `{ rows: [] }` for ALL queries, including:
- `INSERT ... RETURNING id, submitted_at`
- `SELECT` queries expecting rows

This caused:
1. `createKYCSubmission()` to return `rows[0]` as `undefined`
2. `approveKYC()` to fail when trying to access `rows[0].id`
3. All wallet tests to fail because KYC submission returns `undefined` id

### Evidence
```javascript
// In __mocks__/pg.js (original)
query: jest.fn().mockResolvedValue({ rows: [] }),  // Always returns empty rows
```

When `createKYCSubmission()` executes:
```javascript
const { rows } = await client.query(
  `INSERT INTO kyc_submissions ... RETURNING id, submitted_at`,
  [...]
);
// rows = [] → rows[0] = undefined
await client.query(
  `UPDATE users SET kyc_submission_id=$2 ... WHERE id=$4`,
  [fullName, rows[0].id, ...]  // TypeError: Cannot read properties of undefined (reading 'id')
```

---

## Fix Applied

### 1. Fixed pg Mock (`__mocks__/pg.js`)
```javascript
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
```

### 2. Fixed Jest Config
- Added `cache: false` to `jest.config.workflow.mjs` to prevent stale mock caching
- Added `jest.doMock('pg', () => jest.requireActual('pg'))` in setup.js (with caveats)

---

## Current Status

### Fixed
- ✅ `INSERT ... RETURNING` queries now return mock rows with generated IDs
- ✅ `createKYCSubmission()` returns valid `rows[0]` with `id`
- ✅ `approveKYC()` can access `rows[0].id`

### Remaining Issues
1. **Sentry mock**: Works but needs verification
2. **TypeScript errors**: In `pricing.d.ts` and `subscription.js` imports (Task 4)
3. **Auth tests**: Still failing due to mock pool returning empty rows for SELECT queries
4. **Redis**: Connection timeout (expected in test env)

---

## Reproduction Test

```javascript
// e2e/workflow-pg-mock-test.test.js
test('PG Mock handles INSERT RETURNING', async () => {
  const pool = new pg.Pool();
  const client = await pool.connect();
  
  const result = await client.query(
    `INSERT INTO kyc_submissions ... RETURNING id, submitted_at`,
    [userId, 'Test User', 'pan', '+919876543210', '0xhash', ...]
  );
  
  expect(result.rows).toBeDefined();
  expect(result.rows.length).toBeGreaterThan(0);
  expect(result.rows[0].id).toBeDefined();
});
```

**Result after fix:** ✅ PASS

---

## Files Changed
- `__mocks__/pg.js` - Enhanced mock to handle INSERT RETURNING
- `jest.config.workflow.mjs` - Added `cache: false`
- `src/tests/setup.js` - Added `jest.doMock('pg', ...)` (with caveats)

---

## Verification
Run: `npx jest --config=jest.config.workflow.mjs e2e/workflow-c-wallet.test.js -t "C1"`
- Expected: PASS (after fix)
- Previously: FAIL with `TypeError: Cannot read properties of undefined (reading 'id')`