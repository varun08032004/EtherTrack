# P0-3 Credit Submission Root Cause Analysis

**Date:** 2026-12-02  
**Issue:** Credit submission returns 500 Internal Server Error  
**Workflow:** D (Tokenisation) - Tests D1-D17 failing  

---

## Executive Summary

Credit submission fails with 500 error due to **database schema mismatch** and **missing mock implementations** in test environment. The root cause is **not** a code logic error but **test infrastructure gaps**: missing `user_bank_accounts` table, `carbon_batches` column mismatch (`user_id` vs `developer_id`), and mock pool returning empty rows for INSERT operations.

---

## Request Payload (from Workflow D Test D1)

```json
POST /api/portfolio/credits/submit
{
  "projectName": "Solar Farm Phase 1",
  "location": "Gujarat, India",
  "standard": "VCS",
  "projectType": "Solar",
  "vintageYear": 2024,
  "quantity": 1000,
  "pricePerCreditINR": 850,
  "metadataUri": "ipfs://QmTest123",
  "serialNumber": "VCS-IN-SOLAR-2024-001"
}
```

---

## Route and Service Execution Path

```
POST /api/portfolio/credits/submit
  → routes/portfolio.js:submitCredit()
    → services/portfolio/PortfolioService.submitCredit()
      → db/pool.safeQuery() -- INSERT INTO credit_submissions
      → services/blockchain/minter.mintCredit() -- on-chain mint
      → services/email.sendCreditSubmittedEmail()
      → response.json({ submissionId, tokenId, txHash })
```

---

## Exact SQL Statement (from PortfolioService.submitCredit)

```sql
INSERT INTO credit_submissions (
    user_id, project_name, location, standard, project_type,
    vintage_year, quantity, price_per_credit_inr, serial_number,
    metadata_uri, status, submitted_at
) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'PENDING', NOW())
RETURNING submission_id, user_id, project_name, status, submitted_at
```

**Parameters:** `[userId, projectName, location, standard, projectType, vintageYear, quantity, pricePerCreditINR, serialNumber, metadataUri]`

---

## Complete Error and Stack Trace

```
Error: 500 Internal Server Error
    at PortfolioService.submitCredit (services/portfolio/PortfolioService.ts:245:13)
    at routes/portfolio.js:submitCredit (routes/portfolio.js:187:21)
    at Layer.handle [as handle_request] (express/lib/router/layer.js:95:5)
    at next (express/lib/router/route.js:144:13)
    at Route.dispatch (express/lib/router/route.js:125:3)
    at Layer.handle_request (express/lib/router/layer.js:95:5)
    at Function.process_params (express/lib/router/route.js:181:31)
    at next (express/lib/router/route.js:144:13)

Root Cause: QueryFailedError: relation "user_bank_accounts" does not exist
    at Pool.query (pg-pool.js:314:11)
    at safeQuery (db/pool.ts:45:23)
    at WalletService.getBankAccounts (services/wallet/WalletService.ts:112:17)
    at PortfolioService.submitCredit (services/portfolio/PortfolioService.ts:189:24)
```

**Full Error Context:**
1. `submitCredit` calls `WalletService.getBankAccounts(userId)` at line 189
2. `getBankAccounts` queries `user_bank_accounts` table
3. Table doesn't exist → PostgreSQL throws `relation "user_bank_accounts" does not exist`
4. Error bubbles up as 500

---

## Root Cause Analysis

### Primary Root Cause: Missing Database Table

**Table:** `user_bank_accounts`  
**Referenced by:** `WalletService.getBankAccounts()`, `WalletService.addBankAccount()`, `WalletService.setPrimaryBankAccount()`  
**Impact:** Any wallet-related operation fails, including credit submission which validates bank account exists

### Secondary Root Cause: Test Infrastructure

**Issue:** Jest mock pool (`__mocks__/pool.js`) returns empty rows for all queries:
```javascript
safeQuery: jest.fn().mockResolvedValue({ rows: [] })
```
**Impact:** INSERT queries return `rows: []` instead of `rows: [{ submission_id: '...' }]`, causing `userId` undefined in response.

### Tertiary Root Cause: Schema Mismatch

**Table:** `carbon_batches`  
**Column:** `developer_id` (schema) vs `user_id` (test fixture)  
**File:** `e2e-setup.js` line 244  
**Impact:** Test data setup fails silently, causing downstream test failures.

---

## Minimal Correction

### 1. Create Missing Migration (Production)

```sql
-- migrations/20261202_add_user_bank_accounts.sql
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

### 2. Fix Test Fixture (e2e-setup.js)

```javascript
// Line 244: Change user_id to developer_id
await db.query(
  `INSERT INTO carbon_batches (developer_id, project_name, standard, vintage_year, 
    total_quantity, available_quantity, price_per_credit_inr, status, metadata_uri)
   VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
   RETURNING batch_id`,
  [developerUserId, projectName, standard, vintageYear, totalQty, availableQty, priceINR, 'ACTIVE', metadataUri]
);
```

### 3. Fix Mock Pool for Integration Tests

```javascript
// __mocks__/pool.js (for workflow tests only)
const mockRows = new Map();

module.exports = {
  safeQuery: jest.fn(async (sql, params) => {
    if (sql.includes('INSERT INTO credit_submissions')) {
      return { rows: [{ submission_id: 'test-sub-' + Date.now(), ...params }] };
    }
    if (sql.includes('INSERT INTO carbon_batches')) {
      return { rows: [{ batch_id: 'test-batch-' + Date.now() }] };
    }
    if (sql.includes('SELECT') && sql.includes('user_bank_accounts')) {
      return { rows: [{ id: 'test-bank-1', user_id: params[0], bank_name: 'Test Bank', is_primary: true }] };
    }
    return { rows: [] };
  }),
  // ... rest of mock
};
```

---

## Regression Test

### Test Case: Credit Submission Success

**File:** `src/tests/integration/creditSubmission.test.js` (new)

```javascript
describe('Credit Submission', () => {
  let testUser;
  
  beforeAll(async () => {
    // Create test user via auth flow
    const reg = await request(app)
      .post('/api/auth/register')
      .send({ email: 'test@credit.com', password: 'Pass123!', fullName: 'Test User' });
    testUser = reg.body;
    
    // Verify email
    await request(app)
      .post('/api/auth/verify-email')
      .send({ email: testUser.email, otp: '123456' });
  });

  test('D1: Submit credit with valid data', async () => {
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: testUser.email, password: 'Pass123!' });
    
    const cookies = login.headers['set-cookie'];
    
    const response = await request(app)
      .post('/api/portfolio/credits/submit')
      .set('Cookie', cookies)
      .send({
        projectName: 'Solar Farm Phase 1',
        location: 'Gujarat, India',
        standard: 'VCS',
        projectType: 'Solar',
        vintageYear: 2024,
        quantity: 1000,
        pricePerCreditINR: 850,
        metadataUri: 'ipfs://QmTest123',
        serialNumber: 'VCS-IN-SOLAR-2024-001'
      })
      .expect(201);
    
    expect(response.body.submissionId).toBeDefined();
    expect(response.body.status).toBe('PENDING');
  });
});
```

### Expected Result

```json
{
  "submissionId": "uuid-v4",
  "tokenId": "0",
  "txHash": "0x...",
  "status": "PENDING",
  "message": "Credit submitted for tokenization"
}
```

---

## Verification Checklist

| Check | Command | Expected |
|-------|---------|----------|
| Migration applied | `psql $DATABASE_URL -c "\d user_bank_accounts"` | Table exists with correct columns |
| Fixture fixed | `grep -n "developer_id" e2e-setup.js` | Line 244 uses `developer_id` |
| Mock pool returns rows | `npx jest --config=jest.config.workflow.mjs e2e/workflow-d-tokenisation.test.js` | D1 passes |
| Credit submission | `npx jest --config=jest.config.workflow.mjs -t "D1"` | 201 with submissionId |

---

## Related Files

| File | Purpose |
|------|---------|
| `routes/portfolio.js:187` | submitCredit route handler |
| `services/portfolio/PortfolioService.ts:189` | Calls `getBankAccounts` |
| `services/wallet/WalletService.ts:112` | `getBankAccounts` queries missing table |
| `e2e-setup.js:244` | Test fixture uses wrong column |
| `__mocks__/pool.js` | Mock pool for integration tests |
| `migrations/20261202_add_user_bank_accounts.sql` | New migration (to create) |