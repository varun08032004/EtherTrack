// Set required environment variables before importing app
process.env.ALCHEMY_RPC = process.env.ALCHEMY_RPC || 'https://eth-sepolia.g.alchemy.com/v2/mock-key';
process.env.PINATA_API_KEY = process.env.PINATA_API_KEY || 'mock-key';
process.env.PINATA_SECRET_KEY = process.env.PINATA_SECRET_KEY || 'mock-secret';
process.env.KYC_REGISTRY_ADDRESS = process.env.KYC_REGISTRY_ADDRESS || '0x1234567890123456789012345678901234567890';
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_mock';
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'mock-secret';
process.env.RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || 'mock-webhook-secret';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-key-min-32-chars-long';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'test-refresh-secret-min-32-chars-long';
process.env.TOTP_ENCRYPTION_KEY = process.env.TOTP_ENCRYPTION_KEY || 'dGVzdF90b3RwX2VuY3J5cHRpb25fa2V5XzMyX2J5dGVzX2Jhc2U2NA==';
process.env.COOKIE_SECRET = process.env.COOKIE_SECRET || 'test-cookie-secret-min-32-chars-long';
process.env.SMTP_HOST = process.env.SMTP_HOST || 'smtp.gmail.com';
process.env.SMTP_USER = process.env.SMTP_USER || 'mock@test.com';
process.env.SMTP_PASS = process.env.SMTP_PASS || 'mock-pass';
process.env.SMTP_FROM = process.env.SMTP_FROM || 'noreply@test.com';
process.env.ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@ethertrack.com';
process.env.FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';
process.env.BASE_URL = process.env.BASE_URL || 'http://localhost:5000';
process.env.ERP_CREDS_KEY = process.env.ERP_CREDS_KEY || 'bW9ja19lcnBfY3JlZHNfa2V5XzMyX2J5dGVzX2Jhc2U2NA==';
process.env.CHAIN_SIGNER_PRIVATE_KEY = process.env.CHAIN_SIGNER_PRIVATE_KEY || '0x1234567890123456789012345678901234567890123456789012345678901234';
process.env.SIGNER_WALLET = process.env.SIGNER_WALLET || '0x1234567890123456789012345678901234567890';
process.env.POLYGON_RPC_URL = process.env.POLYGON_RPC_URL || 'https://polygon-rpc.com';
process.env.POLYGON_NETWORK = process.env.POLYGON_NETWORK || 'sepolia';
process.env.COMPANY_USER_ID = process.env.COMPANY_USER_ID || '00000000-0000-0000-0000-000000000001';
process.env.COMPANY_FUND_ACCOUNT_ID = process.env.COMPANY_FUND_ACCOUNT_ID || '00000000-0000-0000-0000-000000000001';
process.env.PLATFORM_SYNC_CORPORATE_WRITE_TOKEN = process.env.PLATFORM_SYNC_CORPORATE_WRITE_TOKEN || 'mock-token';
process.env.PLATFORM_SYNC_COUPON_WRITE_TOKEN = process.env.PLATFORM_SYNC_COUPON_WRITE_TOKEN || 'mock-token';
process.env.PLATFORM_SYNC_PRICING_WRITE_TOKEN = process.env.PLATFORM_SYNC_PRICING_WRITE_TOKEN || 'mock-token';
process.env.ETH_INR_FALLBACK = process.env.ETH_INR_FALLBACK || '85.00';
process.env.DATABASE_READ_URL = process.env.DATABASE_READ_URL || '';
process.env.CHAIN_ID = process.env.CHAIN_ID || '11155111';
process.env.CUSTODY_WALLET_PRIVATE_KEY = process.env.CUSTODY_WALLET_PRIVATE_KEY || '0x1234567890123456789012345678901234567890123456789012345678901234';
process.env.CREDIT_TOKEN_ADDRESS = process.env.CREDIT_TOKEN_ADDRESS || '0x1234567890123456789012345678901234567890';
process.env.MARKETPLACE_ADDRESS = process.env.MARKETPLACE_ADDRESS || '0x1234567890123456789012345678901234567890';
process.env.USDC_ADDRESS = process.env.USDC_ADDRESS || '0x1234567890123456789012345678901234567890';
process.env.CARBON_CREDIT_TOKEN_ADDRESS = process.env.CARBON_CREDIT_TOKEN_ADDRESS || '0x1234567890123456789012345678901234567890';
process.env.KYC_REGISTRY_ADDRESS = process.env.KYC_REGISTRY_ADDRESS || '0x1234567890123456789012345678901234567890';
process.env.CREDIT_LEDGER_ADDRESS = process.env.CREDIT_LEDGER_ADDRESS || '0x1234567890123456789012345678901234567890';
process.env.CUSTODY_WALLET_ADDRESS = process.env.CUSTODY_WALLET_ADDRESS || '0x1234567890123456789012345678901234567890';
process.env.ETHERTRACK_CUSTODY_PRIVATE_KEY = process.env.ETHERTRACK_CUSTODY_PRIVATE_KEY || '0x1234567890123456789012345678901234567890123456789012345678901234';
process.env.MINTER_WALLET_ADDRESS = process.env.MINTER_WALLET_ADDRESS || '0x1234567890123456789012345678901234567890';
process.env.MINTER_PRIVATE_KEY = process.env.MINTER_PRIVATE_KEY || '0x1234567890123456789012345678901234567890123456789012345678901234';

// Mock Redis module before any imports
const mockRedisClient = {
  duplicate: () => mockRedisClient,
  subscribe: (channel, callback) => callback && callback(null),
  on: (event, handler) => {},
  del: async (...keys) => keys.length,
  scan: async (cursor, match, pattern, count) => ['0', []],
  expire: async (key, seconds) => 1,
  info: async (section) => '',
  ping: async () => 'PONG',
  publish: async (channel, message) => 1,
  pipeline: () => ({
    del: (key) => {},
    expire: (key, seconds) => {},
    exec: async () => []
  }),
  quit: async () => 'OK',
  on: (event, handler) => {}
};

const { Pool } = require('pg');
const { faker } = require('@faker-js/faker');

const TEST_DB_CONFIG = {
  host: process.env.TEST_DB_HOST || 'localhost',
  port: parseInt(process.env.TEST_DB_PORT || '5432'),
  database: process.env.TEST_DB_NAME || 'ethertrack_test',
  user: process.env.TEST_DB_USER || 'postgres',
  password: process.env.TEST_DB_PASSWORD || 'postgres',
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
};

const TEST_CONFIG = {
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3000',
  backendUrl: process.env.BACKEND_URL || 'http://localhost:5000',
  apiBase: '/api',
  jwtSecret: process.env.JWT_SECRET || 'test-secret-key',
  adminEmail: process.env.ADMIN_EMAIL || 'admin@ethertrack.com',
  adminPassword: process.env.ADMIN_PASSWORD || 'AdminPass123!',
  testTimeout: 60000,
  playwrightTimeout: 120000,
};

const createTestPool = () => new Pool(TEST_DB_CONFIG);

const generateTestUser = () => ({
  email: `test-${faker.string.alphanumeric(8)}@example.com`,
  password: 'TestPass123!',
  fullName: faker.person.fullName(),
});

const generateTestCredit = (overrides = {}) => ({
  projectName: `Test Project ${faker.string.alphanumeric(6)}`,
  projectLocation: 'Karnataka, India',
  country: 'India',
  standard: 'VCS',
  projectId: `VCS-${faker.number.int({ min: 1000, max: 9999 })}`,
  projectType: 'Renewable Energy',
  developer: faker.company.name(),
  quantity: faker.number.int({ min: 100, max: 10000 }),
  vintageYear: 2023,
  expiryDate: '2033-12-31',
  registrySerial: `VCS-${faker.number.int({ min: 1000, max: 9999 })}-2023-${faker.string.alphanumeric(3).toUpperCase()}`,
  docIpfsHash: `Qm${faker.string.alphanumeric(44)}`,
  creditType: 'voluntary',
  cbamEligible: false,
  sdgTags: [7, 13, 15],
  ...overrides,
});

const generateOwnershipProof = () => {
  const content = `Ownership Proof for ${faker.company.name()}\nDate: ${new Date().toISOString()}\nSerial: ${generateTestCredit().registrySerial}`;
  return Buffer.from(content);
};

const waitForCondition = async (
  condition,
  timeout = 10000,
  interval = 500
) => {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await condition()) return;
    await new Promise(resolve => setTimeout(resolve, interval));
  }
  throw new Error(`Condition not met within ${timeout}ms`);
};

const retryRequest = async (requestFn, retries = 3, delay = 1000) => {
  let lastError;
  for (let i = 0; i < retries; i++) {
    try {
      return await requestFn();
    } catch (error) {
      lastError = error;
      await new Promise(resolve => setTimeout(resolve, delay * (i + 1)));
    }
  }
  throw lastError;
};

const measureResponseTime = async (fn) => {
  const start = Date.now();
  const result = await fn();
  const duration = Date.now() - start;
  return { result, duration };
};

const SQL_INJECTION_PAYLOADS = [
  "' OR '1'='1",
  "'; DROP TABLE carbon_batches; --",
  "' UNION SELECT * FROM users --",
  "'; INSERT INTO carbon_batches (project_name) VALUES ('hacked'); --",
  "1; UPDATE users SET role='admin' WHERE email='attacker@test.com'; --",
  "' OR 1=1; --",
  "admin'--",
  "' OR 'x'='x",
  "'; EXEC xp_cmdshell('dir'); --",
  "1' OR '1'='1' /*",
  "'; WAITFOR DELAY '00:00:05'; --",
];

const XSS_PAYLOADS = [
  '<script>alert("XSS")</script>',
  '<img src=x onerror=alert("XSS")>',
  '<svg onload=alert("XSS")>',
  'javascript:alert("XSS")',
  '<iframe src="javascript:alert(`XSS`)">',
  '<body onload=alert("XSS")>',
  '<input onfocus=alert("XSS") autofocus>',
  '<select onfocus=alert("XSS") autofocus>',
  '<textarea onfocus=alert("XSS") autofocus>',
  '<keygen onfocus=alert("XSS") autofocus>',
  '<video><source onerror="alert(\'XSS\')">',
  '<audio src=x onerror=alert("XSS")>',
  '<details open ontoggle=alert("XSS")>',
  '<marquee onstart=alert("XSS")>',
  '<form><button formaction="javascript:alert(\'XSS\')">',
];

const cleanupTestData = async (pool, userId) => {
  await pool.query(`DELETE FROM credit_ledger_entries WHERE user_id = $1`, [userId]);
  await pool.query(`DELETE FROM credit_ledger_balances WHERE user_id = $1`, [userId]);
  await pool.query(`DELETE FROM carbon_batches WHERE user_id = $1`, [userId]);
  await pool.query(`DELETE FROM projects WHERE developer_id = $1`, [userId]);
  await pool.query(`DELETE FROM users WHERE id = $1`, [userId]);
};

const validateFinancialInvariants = (quantity, pricePerCredit) => {
  const totalGross = quantity * pricePerCredit;
  const buyerFee = Math.floor(totalGross * 50 / 10000);
  const sellerFee = Math.floor(totalGross * 50 / 10000);
  const totalFee = buyerFee + sellerFee;
  const gst = Math.round(totalFee * 0.18);
  const buyerTax = Math.floor(gst / 2);
  const sellerTax = gst - buyerTax;
  
  const buyerTotalDebit = totalGross + buyerFee + buyerTax;
  const sellerNetCredit = totalGross - sellerFee - sellerTax;
  const platformRevenue = buyerFee + sellerFee;
  
  return {
    totalGross,
    buyerFee,
    sellerFee,
    totalFee,
    gst,
    buyerTax,
    sellerTax,
    buyerTotalDebit,
    sellerNetCredit,
    platformRevenue,
    invariantHolds: buyerTotalDebit === sellerNetCredit + platformRevenue + gst,
  };
};

const validateCCTSPriceBand = (price) => {
  return price >= 60000 && price <= 120000;
};

const getTimestamp = () => new Date().toISOString();

const logTestResult = (testName, passed, details) => {
  const status = passed ? '✅ PASS' : '❌ FAIL';
  console.log(`[${getTimestamp()}] ${status} ${testName}${details ? ` - ${details}` : ''}`);
};

const generateTestReport = (results) => {
  const passed = results.filter(r => r.passed).length;
  const failed = results.filter(r => !r.passed).length;
  const totalDuration = results.reduce((sum, r) => sum + r.duration, 0);
  
  return {
    summary: {
      total: results.length,
      passed,
      failed,
      passRate: (passed / results.length * 100).toFixed(2) + '%',
      totalDuration: `${totalDuration}ms`,
    },
    details: results,
    timestamp: getTimestamp(),
  };
};

module.exports = {
  TEST_DB_CONFIG,
  TEST_CONFIG,
  createTestPool,
  generateTestUser,
  generateTestCredit,
  generateOwnershipProof,
  waitForCondition,
  retryRequest,
  measureResponseTime,
  SQL_INJECTION_PAYLOADS,
  XSS_PAYLOADS,
  cleanupTestData,
  validateFinancialInvariants,
  validateCCTSPriceBand,
  getTimestamp,
  logTestResult,
  generateTestReport,
};