// Workflow Test Setup - uses pg mock for database
require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });

console.log('workflow-setup.js loaded');

// Mock taxCalculator for FeeService
const mockTaxCalculator = {
  calculate: jest.fn((amount, party, context) => {
    const taxRate = 0.18;
    const totalTax = Math.round(amount * taxRate);
    const isInterState = context?.isInterState ?? false;
    
    return {
      taxableAmount: amount,
      taxRate,
      cgst: isInterState ? 0 : Math.round(amount * 0.09),
      sgst: isInterState ? 0 : Math.round(amount * 0.09),
      igst: isInterState ? totalTax : 0,
      totalTax,
      hsCode: '999799'
    };
  })
};

global.mockTaxCalculator = mockTaxCalculator;

// Mock defaultTaxCalculator from domain/types
jest.mock('../../domain/types.ts', () => ({
  defaultTaxCalculator: mockTaxCalculator,
  TaxCalculator: jest.fn()
}), { virtual: true });

jest.mock('../../domain/types', () => ({
  defaultTaxCalculator: mockTaxCalculator,
  TaxCalculator: jest.fn()
}), { virtual: true });

// Mock the settlement exports
jest.mock('../../services/settlement/SettlementEngine.ts', () => ({
  SettlementEngine: jest.fn(),
  defaultTaxCalculator: mockTaxCalculator
}), { virtual: true });

jest.mock('../../services/settlement/SettlementEngine', () => ({
  SettlementEngine: jest.fn(),
  defaultTaxCalculator: mockTaxCalculator
}), { virtual: true });

jest.mock('../../services/settlement/index.ts', () => ({
  SettlementEngine: jest.fn(),
  defaultTaxCalculator: mockTaxCalculator
}), { virtual: true });

jest.mock('../../services/settlement/index', () => ({
  SettlementEngine: jest.fn(),
  defaultTaxCalculator: mockTaxCalculator
}), { virtual: true });

// Mock ethers for ALL modules (using setupFiles to mock before any modules load)
// This mock is defined in setup-files/ethers-global-mock.js

// Mock SettlementEngine for E2E tests - individual test files provide their own mocks
// jest.mock('../../services/settlement/SettlementEngine.ts', () => { ... });

// Mock ListingService for E2E tests
jest.mock('../../services/listing/ListingService.ts', () => {
  const mockListingServiceInstance = {
    createListing: jest.fn(),
    cancelListing: jest.fn(),
    getListing: jest.fn(),
    getUserListings: jest.fn(),
    getMarketListings: jest.fn()
  };
  return {
    ListingService: jest.fn().mockImplementation(() => mockListingServiceInstance)
  };
}, { virtual: true });

// Mock TradeService for E2E tests
jest.mock('../../services/trade/TradeService.ts', () => {
  const mockTradeServiceInstance = {
    checkoutOrder: jest.fn(),
    checkoutVerify: jest.fn(),
    walletCheckout: jest.fn(),
    recordEth: jest.fn(),
    verifyOnChain: jest.fn(),
    getInvoice: jest.fn(),
    hasInvoice: jest.fn(),
    history: jest.fn(),
    stats: jest.fn(),
    myFees: jest.fn(),
    ethRate: jest.fn()
  };
  return {
    TradeService: jest.fn().mockImplementation(() => mockTradeServiceInstance)
  };
}, { virtual: true });

// Mock PaymentService for E2E tests
jest.mock('../../services/payment/PaymentService.ts', () => {
  const mockPaymentServiceInstance = {
    createPayment: jest.fn(),
    verifyPayment: jest.fn(),
    refundPayment: jest.fn()
  };
  return {
    PaymentService: jest.fn().mockImplementation(() => mockPaymentServiceInstance)
  };
}, { virtual: true });

jest.mock('../../services/payment/PaymentService', () => {
  const mockPaymentServiceInstance = {
    createPayment: jest.fn(),
    verifyPayment: jest.fn(),
    refundPayment: jest.fn()
  };
  return {
    PaymentService: jest.fn().mockImplementation(() => mockPaymentServiceInstance)
  };
}, { virtual: true });

// Mock FeeService for E2E tests
jest.mock('../../services/fee/FeeService.ts', () => {
  console.log('Mocking FeeService.ts');
  function MockFeeService(taxCalculator, platformFeeBps, platformGstin, placeOfSupply) {
    this.taxCalculator = taxCalculator;
    this.platformFeeBps = platformFeeBps;
    this.platformGstin = platformGstin;
    this.placeOfSupply = placeOfSupply;
  }
  MockFeeService.prototype.calculateFees = jest.fn();
  MockFeeService.prototype.getFee = jest.fn();
  MockFeeService.prototype.collectFees = jest.fn();
  return { FeeService: MockFeeService };
}, { virtual: true });

jest.mock('../../services/fee/FeeService', () => {
  console.log('Mocking FeeService (no ext)');
  function MockFeeService(taxCalculator, platformFeeBps, platformGstin, placeOfSupply) {
    this.taxCalculator = taxCalculator;
    this.platformFeeBps = platformFeeBps;
    this.platformGstin = platformGstin;
    this.placeOfSupply = placeOfSupply;
  }
  MockFeeService.prototype.calculateFees = jest.fn();
  MockFeeService.prototype.getFee = jest.fn();
  MockFeeService.prototype.collectFees = jest.fn();
  return { FeeService: MockFeeService };
}, { virtual: true });

// Mock CustodyAdapterFactory
jest.mock('../../services/custody/index.ts', () => {
  const mockOnChainAdapter = {
    listCredit: jest.fn().mockResolvedValue({ txHash: '0xmock', listingId: 1 }),
    buyCredit: jest.fn().mockResolvedValue({ txHash: '0xmock', tradeId: 'trade-1' }),
    cancelListing: jest.fn().mockResolvedValue({ txHash: '0xmock' }),
    getBalance: jest.fn().mockResolvedValue({ balance: 1000 }),
    getListing: jest.fn().mockResolvedValue({ price: 85000, amount: 100, seller: '0xseller' }),
    getTradeHistory: jest.fn().mockResolvedValue([]),
    getBalanceOf: jest.fn().mockResolvedValue(1000),
    approve: jest.fn().mockResolvedValue({ txHash: '0xapprove_hash' }),
    getAllowance: jest.fn().mockResolvedValue(1000000)
  };

  const mockLedgerAdapter = {
    listCredit: jest.fn().mockResolvedValue({ listingId: 1 }),
    buyCredit: jest.fn().mockResolvedValue({ tradeId: 'trade-1' }),
    cancelListing: jest.fn().mockResolvedValue({}),
    getBalance: jest.fn().mockResolvedValue({ balance: 1000 }),
    getListing: jest.fn().mockResolvedValue({ price: 85000, amount: 100, seller: '0xseller' }),
    getTradeHistory: jest.fn().mockResolvedValue([]),
    getBalanceOf: jest.fn().mockResolvedValue(1000)
  };

  const CustodyAdapterFactory = {
    getAdapter: jest.fn((type) => type === 'onchain' ? mockOnChainAdapter : mockLedgerAdapter),
    getOnChainAdapter: jest.fn().mockReturnValue(mockOnChainAdapter),
    getLedgerAdapter: jest.fn().mockReturnValue(mockLedgerAdapter),
    isInitialized: jest.fn().mockReturnValue(true),
    getConfig: jest.fn().mockReturnValue({})
  };

  return { CustodyAdapterFactory };
}, { virtual: true });

jest.mock('../../services/custody/index', () => {
  const mockOnChainAdapter = {
    listCredit: jest.fn().mockResolvedValue({ txHash: '0xmock', listingId: 1 }),
    buyCredit: jest.fn().mockResolvedValue({ txHash: '0xmock', tradeId: 'trade-1' }),
    cancelListing: jest.fn().mockResolvedValue({ txHash: '0xmock' }),
    getBalance: jest.fn().mockResolvedValue({ balance: 1000 }),
    getListing: jest.fn().mockResolvedValue({ price: 85000, amount: 100, seller: '0xseller' }),
    getTradeHistory: jest.fn().mockResolvedValue([]),
    getBalanceOf: jest.fn().mockResolvedValue(1000),
    approve: jest.fn().mockResolvedValue({ txHash: '0xapprove_hash' }),
    getAllowance: jest.fn().mockResolvedValue(1000000)
  };

  const mockLedgerAdapter = {
    listCredit: jest.fn().mockResolvedValue({ listingId: 1 }),
    buyCredit: jest.fn().mockResolvedValue({ tradeId: 'trade-1' }),
    cancelListing: jest.fn().mockResolvedValue({}),
    getBalance: jest.fn().mockResolvedValue({ balance: 1000 }),
    getListing: jest.fn().mockResolvedValue({ price: 85000, amount: 100, seller: '0xseller' }),
    getTradeHistory: jest.fn().mockResolvedValue([]),
    getBalanceOf: jest.fn().mockResolvedValue(1000)
  };

  const CustodyAdapterFactory = {
    getAdapter: jest.fn((type) => type === 'onchain' ? mockOnChainAdapter : mockLedgerAdapter),
    getOnChainAdapter: jest.fn().mockReturnValue(mockOnChainAdapter),
    getLedgerAdapter: jest.fn().mockReturnValue(mockLedgerAdapter),
    isInitialized: jest.fn().mockReturnValue(true),
    getConfig: jest.fn().mockReturnValue({})
  };

  return { CustodyAdapterFactory };
}, { virtual: true });

jest.mock('../../services/custody/CustodyAdapterFactory.ts', () => {
  const mockOnChainAdapter = {
    listCredit: jest.fn().mockResolvedValue({ txHash: '0xmock', listingId: 1 }),
    buyCredit: jest.fn().mockResolvedValue({ txHash: '0xmock', tradeId: 'trade-1' }),
    cancelListing: jest.fn().mockResolvedValue({ txHash: '0xmock' }),
    getBalance: jest.fn().mockResolvedValue({ balance: 1000 }),
    getListing: jest.fn().mockResolvedValue({ price: 85000, amount: 100, seller: '0xseller' }),
    getTradeHistory: jest.fn().mockResolvedValue([]),
    getBalanceOf: jest.fn().mockResolvedValue(1000),
    approve: jest.fn().mockResolvedValue({ txHash: '0xapprove_hash' }),
    getAllowance: jest.fn().mockResolvedValue(1000000)
  };

  const mockLedgerAdapter = {
    listCredit: jest.fn().mockResolvedValue({ listingId: 1 }),
    buyCredit: jest.fn().mockResolvedValue({ tradeId: 'trade-1' }),
    cancelListing: jest.fn().mockResolvedValue({}),
    getBalance: jest.fn().mockResolvedValue({ balance: 1000 }),
    getListing: jest.fn().mockResolvedValue({ price: 85000, amount: 100, seller: '0xseller' }),
    getTradeHistory: jest.fn().mockResolvedValue([]),
    getBalanceOf: jest.fn().mockResolvedValue(1000)
  };

  const CustodyAdapterFactory = {
    getAdapter: jest.fn((type) => type === 'onchain' ? mockOnChainAdapter : mockLedgerAdapter),
    getOnChainAdapter: jest.fn().mockReturnValue(mockOnChainAdapter),
    getLedgerAdapter: jest.fn().mockReturnValue(mockLedgerAdapter),
    isInitialized: jest.fn().mockReturnValue(true),
    getConfig: jest.fn().mockReturnValue({})
  };

  return { CustodyAdapterFactory };
}, { virtual: true });

jest.mock('../../services/custody/CustodyAdapterFactory', () => {
  const mockOnChainAdapter = {
    listCredit: jest.fn().mockResolvedValue({ txHash: '0xmock', listingId: 1 }),
    buyCredit: jest.fn().mockResolvedValue({ txHash: '0xmock', tradeId: 'trade-1' }),
    cancelListing: jest.fn().mockResolvedValue({ txHash: '0xmock' }),
    getBalance: jest.fn().mockResolvedValue({ balance: 1000 }),
    getListing: jest.fn().mockResolvedValue({ price: 85000, amount: 100, seller: '0xseller' }),
    getTradeHistory: jest.fn().mockResolvedValue([]),
    getBalanceOf: jest.fn().mockResolvedValue(1000),
    approve: jest.fn().mockResolvedValue({ txHash: '0xapprove_hash' }),
    getAllowance: jest.fn().mockResolvedValue(1000000)
  };

  const mockLedgerAdapter = {
    listCredit: jest.fn().mockResolvedValue({ listingId: 1 }),
    buyCredit: jest.fn().mockResolvedValue({ tradeId: 'trade-1' }),
    cancelListing: jest.fn().mockResolvedValue({}),
    getBalance: jest.fn().mockResolvedValue({ balance: 1000 }),
    getListing: jest.fn().mockResolvedValue({ price: 85000, amount: 100, seller: '0xseller' }),
    getTradeHistory: jest.fn().mockResolvedValue([]),
    getBalanceOf: jest.fn().mockResolvedValue(1000)
  };

  const CustodyAdapterFactory = {
    getAdapter: jest.fn((type) => type === 'onchain' ? mockOnChainAdapter : mockLedgerAdapter),
    getOnChainAdapter: jest.fn().mockReturnValue(mockOnChainAdapter),
    getLedgerAdapter: jest.fn().mockReturnValue(mockLedgerAdapter),
    isInitialized: jest.fn().mockReturnValue(true),
    getConfig: jest.fn().mockReturnValue({})
  };

  return { CustodyAdapterFactory };
}, { virtual: true });

// DO NOT mock db/pool - let the pg mock handle it

// Mock minter service (blockchain)
jest.mock('../../services/minter', () => ({
  verifyKYCOnChain: jest.fn().mockResolvedValue({ success: true, txHash: '0xmock' }),
  mintApprovedCredit: jest.fn().mockResolvedValue({ success: true, txHash: '0xmock' }),
  linkWalletOnChain: jest.fn().mockResolvedValue({ success: true, txHash: '0xmock' }),
  isUserKYCVerified: jest.fn().mockResolvedValue(true),
  getLiveETHRate: jest.fn().mockResolvedValue('2000'),
}));

// Mock cacheStrategy service
jest.mock('../../services/cacheStrategy', () => ({
  getWalletBalance: jest.fn().mockResolvedValue('1000'),
  invalidateUserCache: jest.fn().mockResolvedValue(undefined),
}));

// Mock email service
jest.mock('../../services/email', () => ({
  generateOTP: () => '123456',
  sendVerificationEmail: jest.fn().mockResolvedValue(undefined),
  sendWelcomeEmail: jest.fn().mockResolvedValue(undefined),
  sendPasswordChangedEmail: jest.fn().mockResolvedValue(undefined),
  sendWalletConnectedEmail: jest.fn().mockResolvedValue(undefined),
  sendDepositConfirmedEmail: jest.fn().mockResolvedValue(undefined),
  sendWithdrawalProcessedEmail: jest.fn().mockResolvedValue(undefined),
  sendWithdrawalFailedEmail: jest.fn().mockResolvedValue(undefined),
  sendBankAccountAddedEmail: jest.fn().mockResolvedValue(undefined),
  sendBankAccountRemovedEmail: jest.fn().mockResolvedValue(undefined),
  enqueueEmail: jest.fn().mockResolvedValue(undefined),
  sendEmail: jest.fn().mockResolvedValue(undefined),
  startEmailWorker: jest.fn().mockReturnValue({ stop: jest.fn() }),
  getQueueStats: jest.fn().mockReturnValue({ pending: 0, running: 0, total: 0 }),
}));

// Mock uuid
jest.mock('uuid', () => ({
  v4: () => '00000000-0000-4000-8000-000000000000',
  v5: () => '00000000-0000-5000-8000-000000000000',
  default: { v4: () => '00000000-0000-4000-8000-000000000000' }
}));

// Mock razorpay
jest.mock('razorpay', () => {
  const RazorpayMock = jest.fn().mockImplementation(() => ({
    orders: { create: jest.fn().mockResolvedValue({ id: 'order_test', amount: 10000, currency: 'INR', status: 'created' }) },
    payments: { fetch: jest.fn().mockResolvedValue({ id: 'pay_test', status: 'captured', amount: 10000, currency: 'INR' }) },
    utils: { verifyPaymentSignature: jest.fn().mockReturnValue(true) }
  }));
  return { default: RazorpayMock, __esModule: true, Razorpay: RazorpayMock };
});

// Set test environment variables
process.env.NODE_ENV = 'test';
process.env.ALCHEMY_RPC = 'https://eth-mainnet.alchemyapi.io/v2/test';
process.env.CHAIN_ID = '80001';
process.env.MARKETPLACE_ADDRESS = '0x1234567890123456789012345678901234567890';
process.env.CARBON_CREDIT_TOKEN_ADDRESS = '0x0987654321098765432109876543210987654321';
process.env.KYC_REGISTRY_ADDRESS = '0x1111111111111111111111111111111111111111';
process.env.CREDIT_LEDGER_ADDRESS = '0x2222222222222222222222222222222222222222';
process.env.CUSTODY_WALLET_ADDRESS = '0x3333333333333333333333333333333333333333';
process.env.ETHERTRACK_CUSTODY_PRIVATE_KEY = '0x' + '1'.repeat(64);
process.env.MINTER_PRIVATE_KEY = '0x' + '2'.repeat(64);
process.env.MINTER_WALLET_ADDRESS = '0x4444444444444444444444444444444444444444';
process.env.RAZORPAY_KEY_ID = 'rzp_test_key';
process.env.RAZORPAY_KEY_SECRET = 'rzp_test_secret';
process.env.PLATFORM_GSTIN = '27AAAAA0000A1Z5';
process.env.PLATFORM_FEE_BPS = '100';
process.env.GST_RATE = '0.18';

// Global test utilities
global.testUtils = {
  mockProvider: {
    getBlockNumber: jest.fn().mockResolvedValue(12345678),
    getBlock: jest.fn().mockResolvedValue({ timestamp: Math.floor(Date.now() / 1000) })
  },
  mockWallet: {
    address: '0x1234567890123456789012345678901234567890',
    signTransaction: jest.fn(),
    sendTransaction: jest.fn().mockResolvedValue({ hash: '0xtxhash', wait: jest.fn().mockResolvedValue({ status: 1 }) })
  }
};

// Silence console noise in tests
const originalConsoleError = console.error;
const originalConsoleWarn = console.warn;

beforeAll(() => {
  console.error = (...args) => {
    if (args[0]?.includes?.('act(...)') || args[0]?.includes?.('Warning:')) return;
    originalConsoleError.apply(console, args);
  };
  console.warn = (...args) => {
    if (args[0]?.includes?.('act(...)') || args[0]?.includes?.('Warning:')) return;
    originalConsoleWarn.apply(console, args);
  };
});

afterAll(() => {
  console.error = originalConsoleError;
  console.warn = originalConsoleWarn;
});