# EtherTrack Comprehensive Test Suite

This test suite provides comprehensive automated testing for the carbon credits tokenization workflow, covering:

## Test Categories

### 1. E2E Tests (Playwright) - `tests/e2e/playwright/`
Full user journey testing:
- User submits credit for tokenization
- Admin reviews and approves/rejects credit
- Credit appears in user portfolio after minting
- User lists credit on marketplace
- User delists credit from marketplace
- User retires credits
- Compliance credit (CCTS) flow
- Gold Standard credits with SDG requirements
- Edge cases & error handling

### 2. API Integration Tests - `tests/api/`
Backend API testing with Supertest:
- Credit submission with validation
- Admin credit approval/rejection
- Listing confirmation
- Delisting
- Credit retirement
- Compliance credit flow
- Cross-custody operations
- Financial invariants
- Failure recovery

### 3. Security/Penetration Tests - `tests/security/`
Comprehensive security testing:
- SQL injection prevention
- XSS prevention
- Authentication bypass attempts
- Authorization bypass attempts
- Rate limiting enforcement
- Input validation & sanitization
- CSRF protection
- File upload security
- Information disclosure prevention
- Business logic security
- Concurrency & race conditions

### 4. Production Readiness Tests - `tests/prod-readiness/`
Performance, load, and reliability testing:
- Response time benchmarks
- Concurrent load handling
- Sustained load testing
- Data integrity verification
- Error handling & resilience
- Scalability testing
- Monitoring & observability
- Database schema validation
- Disaster recovery simulation
- Data consistency verification

## Quick Start

```bash
# Install dependencies
cd tests
npm install

# Install Playwright browsers
npm run test:install-browsers

# Run all tests
npm run test:all

# Run specific test suites
npm run test:api          # API integration tests
npm run test:security     # Security/penetration tests
npm run test:prod-readiness  # Production readiness tests
npm run test:e2e          # E2E tests (Playwright)
npm run test:e2e:ui       # E2E tests with UI
```

## Environment Variables

Required environment variables:

```env
# Database
TEST_DB_HOST=localhost
TEST_DB_PORT=5432
TEST_DB_NAME=ethertrack_test
TEST_DB_USER=postgres
TEST_DB_PASSWORD=postgres

# Application URLs
FRONTEND_URL=http://localhost:3000
BACKEND_URL=http://localhost:5000

# Authentication
JWT_SECRET=your-jwt-secret
ADMIN_EMAIL=admin@ethertrack.com
ADMIN_PASSWORD=secure-admin-password
```

## Test Data Management

Tests use isolated test data:
- Unique emails, project names, serial numbers per test run
- Automatic cleanup after test suites
- No interference with production data

## CI/CD Integration

GitHub Actions workflow: `.github/workflows/comprehensive-test-suite.yml`

Runs on:
- Push to main/develop
- Pull requests
- Daily schedule (2 AM UTC)
- Manual dispatch

## Test Reports

After running tests, reports are available at:
- Playwright HTML: `tests/test-results/playwright-report/index.html`
- API Coverage: `tests/test-results/coverage/api/index.html`
- Security Coverage: `tests/test-results/coverage/security/index.html`
- Prod Readiness Coverage: `tests/test-results/coverage/prod-readiness/index.html`
- JUnit XML: `tests/test-results/*-junit.xml`

## Writing New Tests

### E2E Test Pattern
```typescript
test('Description of user action', async ({ page }) => {
  // Setup
  // Action
  // Assertion
});
```

### API Test Pattern
```typescript
it('should do something', async () => {
  const res = await request(app)
    .post('/api/endpoint')
    .set('Authorization', `Bearer ${token}`)
    .send(data);
  
  expect(res.status).toBe(200);
});
```

### Security Test Pattern
```typescript
it.each(PAYLOADS)('should prevent attack: %s', async (payload) => {
  const res = await request(app)
    .post('/api/endpoint')
    .send({ field: payload });
  
  expect([400, 422]).toContain(res.status);
});
```

## Debugging

### E2E Tests
```bash
# Run with headed browser
npm run test:e2e:headed

# Debug specific test
npm run test:e2e:debug -- -g "test name"

# View trace
npx playwright show-trace test-results/trace.zip
```

### API Tests
```bash
# Run with verbose output
npm run test:api -- --verbose

# Run specific test file
npm run test:api -- tests/api/tokenization-api.test.ts
```

## Performance Benchmarks

Expected performance thresholds:
- Health check: < 100ms
- Credit submission: < 500ms
- Portfolio query: < 300ms
- Market listings: < 300ms
- Admin stats: < 500ms

Load test thresholds:
- 100 concurrent submissions: > 80% success
- 50 concurrent queries: 100% success
- 20 concurrent approvals: > 75% success
- 60s sustained load: > 70% success rate

## Security Test Coverage

OWASP Top 10 coverage:
- A01: Broken Access Control ✅
- A02: Cryptographic Failures ✅
- A03: Injection ✅
- A04: Insecure Design ✅
- A05: Security Misconfiguration ✅
- A06: Vulnerable Components ✅
- A07: Authentication Failures ✅
- A08: Software Integrity Failures ✅
- A09: Logging Failures ✅
- A10: SSRF ✅

## Maintenance

### Adding New Test Scenarios
1. Identify the test category
2. Create test file in appropriate directory
3. Follow existing patterns
4. Add to CI/CD if needed

### Updating Test Data
- Use `generateTestCredit()` and `generateTestUser()` from `tests/utils/test-setup.ts`
- Override specific fields as needed
- Ensure unique serial numbers

### Extending Security Tests
- Add payloads to `SQL_INJECTION_PAYLOADS` or `XSS_PAYLOADS`
- Create new test suites for emerging threats
- Update OWASP coverage matrix

## Troubleshooting

### Database Connection Issues
```bash
# Check if postgres is running
docker ps | grep postgres

# Verify connection
psql -h localhost -U postgres -d ethertrack_test
```

### Playwright Browser Issues
```bash
# Reinstall browsers
npx playwright install --with-deps chromium

# Check browser version
npx playwright --version
```

### Test Flakiness
- Increase timeouts in config
- Add proper wait conditions
- Use `waitForCondition` utility
- Check for race conditions in test logic

## Contributing

1. Write tests for new features
2. Maintain test coverage above 80%
3. Follow existing patterns and conventions
4. Update documentation with changes
5. Run full test suite before PR