// Jest E2E Test Setup - Loads environment variables for testing
// MUST be loaded first before any other modules

require('dotenv').config({ path: '.env' });

// Set test-specific environment variables
process.env.NODE_ENV = 'test';
process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 're_test_key';
process.env.UNSUBSCRIBE_SECRET = process.env.UNSUBSCRIBE_SECRET || 'test-unsubscribe-secret';

// Mock external services for testing
jest.setTimeout(120000);

// Global test utilities
global.testUtils = {
  generateTestId: () => `e2e_${Date.now()}_${Math.random().toString(36).substring(7)}`,
  generateEmail: (prefix) => `${prefix}_${Date.now()}_${Math.random().toString(36).substring(7)}@test.example.com`,
};

// Suppress console.error for expected test failures
const originalError = console.error;
console.error = (...args) => {
  if (args[0]?.includes?.('Missing API key') || args[0]?.includes?.('resend')) {
    return;
  }
  originalError.apply(console, args);
};

// Unmock pg to use real database connection for E2E tests
jest.unmock('pg');

// Mock ethers globally for all tests - minimal mock for KYC routes
const EthersError = function(message) { Error.call(this); this.name = 'EthersError'; this.message = message; };
EthersError.prototype = Object.create(Error.prototype);
EthersError.prototype.constructor = EthersError;

jest.mock('ethers', () => ({
  keccak256: (val) => '0x' + '0'.repeat(64),
  toUtf8Bytes: (val) => new TextEncoder().encode(val),
  toBigInt: (val) => BigInt(val),
  formatEther: (val) => val.toString(),
  parseEther: (val) => BigInt(val),
  ZeroHash: '0x' + '0'.repeat(64),
  ZeroAddress: '0x' + '0'.repeat(40),
  formatUnits: (val, decimals) => (Number(val) / Math.pow(10, decimals)).toString(),
  parseUnits: (val, decimals) => BigInt(Math.floor(Number(val) * Math.pow(10, decimals))),
  Interface: () => ({ parseLog: () => {} }),
  EventFragment: function() {},
  FunctionFragment: function() {},
  Error: EthersError,
  Wallet: {
    createRandom: () => ({
      address: '0x' + '1'.repeat(40),
      signMessage: () => Promise.resolve('0x' + '2'.repeat(130)),
      privateKey: '0x' + '3'.repeat(64),
    }),
  },
  verifyMessage: () => '0x' + '1'.repeat(40),
  getAddress: (address) => address,
  JsonRpcProvider: () => ({ getBlockNumber: () => Promise.resolve(12345678), getBlock: () => Promise.resolve({ timestamp: Math.floor(Date.now() / 1000) }) }),
  Contract: () => ({ 
    listCreditFor: () => Promise.resolve({ hash: '0xmock', wait: () => Promise.resolve({ status: 1 }) }), 
    settleINRTrade: () => Promise.resolve({ hash: '0xmock', wait: () => Promise.resolve({ status: 1 }) }), 
    cancelListingFor: () => Promise.resolve({ hash: '0xmock', wait: () => Promise.resolve({ status: 1 }) }), 
    buyCredit: () => Promise.resolve({ hash: '0xmock', wait: () => Promise.resolve({ status: 1 }) }), 
    on: () => {} 
  }),
  WebSocketProvider: () => ({ on: () => {} }),
  toBigInt: (val) => BigInt(val),
  toUtf8Bytes: (val) => new TextEncoder().encode(val),
  keccak256: (val) => '0x' + '0'.repeat(64),
  formatEther: (val) => val.toString(),
  parseEther: (val) => BigInt(val),
  ZeroHash: '0x' + '0'.repeat(64),
  ZeroAddress: '0x' + '0'.repeat(40),
  formatUnits: (val, decimals) => (Number(val) / Math.pow(10, decimals)).toString(),
  parseUnits: (val, decimals) => BigInt(Math.floor(Number(val) * Math.pow(10, decimals))),
  Interface: () => ({ parseLog: () => {} }),
  EventFragment: function() {},
  FunctionFragment: function() {},
  Error: EthersError,
}));

// Mock Firebase Admin SDK for testing
// Make firebase-admin.auth().verifyIdToken throw auth/argument-error to fall through to JWT verification
jest.mock('firebase-admin', () => {
  const mockAuth = {
    verifyIdToken: jest.fn().mockRejectedValue({ 
      code: 'auth/argument-error',
      message: 'Invalid Firebase ID token'
    }),
  };
  
  return {
    initializeApp: jest.fn(),
    apps: [],
    auth: () => mockAuth,
    credential: {
      cert: jest.fn(),
    },
  };
});

// Mock CacheStrategy to avoid Redis dependency in tests
jest.mock('./services/cacheStrategy', () => ({
  getOrSet: jest.fn(async (key, fn) => fn()),
  get: jest.fn().mockResolvedValue(null),
  set: jest.fn().mockResolvedValue(true),
  del: jest.fn().mockResolvedValue(true),
  invalidateEntity: jest.fn().mockResolvedValue(true),
  KEYS: {
    kycStatus: (userId) => `kyc:status:${userId}`,
    userProfile: (userId) => `user:profile:${userId}`,
    userWallet: (userId) => `user:wallet:${userId}`,
    walletBalance: (userId) => `wallet:balance:${userId}`,
    portfolioCredits: (userId) => `portfolio:credits:${userId}`,
  },
  invalidateUserCache: jest.fn().mockResolvedValue(undefined),
}));

console.log('✅ Firebase Admin SDK mocked in test setup');
console.log('✅ pg module unmocked for real database connection');
console.log('✅ ethers module mocked globally');
console.log('✅ CacheStrategy mocked (no Redis dependency)');