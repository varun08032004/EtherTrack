// TypeScript service mocks - runs BEFORE any test files or route files are loaded
// This is a setupFiles entry (runs before test environment)

console.log('[setup-files/typescript-mocks] Installing TypeScript service mocks...');

// Mock the problematic TypeScript services before any route files import them
// These mocks are hoisted and run before any module imports

// Mock OrderBookService
jest.mock('../src/services/marketplace/orderBookService', () => ({
  OrderBookService: class OrderBookService {
    constructor() { this.orders = new Map(); }
    async createOrder(orderData) {
      const orderId = `order_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      return { id: orderId, ...orderData, status: 'OPEN', createdAt: new Date() };
    }
    async matchOrder(orderId) { return { success: true, tradeId: `trade_${Date.now()}` }; }
    async cancelOrder(orderId) { return { success: true }; }
    async getOrderBook(listingId) { return { bids: [], asks: [] }; }
    async getUserOrders(userId) { return []; }
  },
}));

// Mock InventoryService
jest.mock('../src/services/inventory/InventoryService', () => ({
  inventoryService: {
    getAvailableCredits: jest.fn().mockResolvedValue([]),
    reserveCredits: jest.fn().mockResolvedValue({ success: true, reservationId: 'test-reservation' }),
    releaseCredits: jest.fn().mockResolvedValue({ success: true }),
    transferCredits: jest.fn().mockResolvedValue({ success: true }),
    getUserInventory: jest.fn().mockResolvedValue([]),
    getBatchBalance: jest.fn().mockResolvedValue(1000),
    commitReservation: jest.fn().mockResolvedValue({ transferId: 'test-transfer', sellerDeducted: 100, buyerCredited: 100, operations: [] }),
  },
}));

// Mock SettlementEngine
jest.mock('../src/services/settlement/SettlementEngine', () => ({
  SettlementEngine: jest.fn().mockImplementation(() => ({
    executeStateTransition: jest.fn().mockResolvedValue({}),
    getTradeForTransition: jest.fn().mockResolvedValue({}),
    recordSettlementOperation: jest.fn().mockResolvedValue({}),
    transitionToValidated: jest.fn().mockResolvedValue({}),
    transitionToFundsReserved: jest.fn().mockResolvedValue({}),
    transitionToCreditsReserved: jest.fn().mockResolvedValue({}),
    transitionToSettlementPending: jest.fn().mockResolvedValue({}),
    transitionToCreditTransferSubmitted: jest.fn().mockResolvedValue({}),
    transitionToCreditTransferConfirmed: jest.fn().mockResolvedValue({}),
    transitionToPaymentSettled: jest.fn().mockResolvedValue({}),
    transitionToFeesCollected: jest.fn().mockResolvedValue({}),
    transitionToSellerPaid: jest.fn().mockResolvedValue({}),
    transitionToBuyerCredited: jest.fn().mockResolvedValue({}),
    transitionToSettled: jest.fn().mockResolvedValue({}),
    compensateFailedTrade: jest.fn().mockResolvedValue({}),
    getTrade: jest.fn().mockResolvedValue({}),
    updateTradeState: jest.fn().mockResolvedValue({}),
  })),
}));

// Mock TradeService
jest.mock('../src/services/trade/TradeService', () => ({
  TradeService: jest.fn().mockImplementation(() => ({
    checkoutOrder: jest.fn().mockResolvedValue({ tradeId: 'test-trade', paymentId: 'test-payment' }),
    checkoutVerify: jest.fn().mockResolvedValue({ verified: true }),
    walletCheckout: jest.fn().mockResolvedValue({ tradeId: 'test-trade' }),
    recordEth: jest.fn().mockResolvedValue({}),
    verifyOnChain: jest.fn().mockResolvedValue({ verified: true }),
    getInvoice: jest.fn().mockResolvedValue({}),
    hasInvoice: jest.fn().mockResolvedValue(false),
    history: jest.fn().mockResolvedValue([]),
    stats: jest.fn().mockResolvedValue({}),
    myFees: jest.fn().mockResolvedValue({}),
    ethRate: jest.fn().mockResolvedValue('2000'),
  })),
}));

// Mock PaymentService
jest.mock('../src/services/payment/PaymentService', () => ({
  PaymentService: jest.fn().mockImplementation(() => ({
    createRazorpayOrder: jest.fn().mockResolvedValue({ orderId: 'test-order', amount: 10000, currency: 'INR', paymentCapture: true }),
    captureRazorpayPayment: jest.fn().mockResolvedValue({}),
    fetchRazorpayPayment: jest.fn().mockResolvedValue({ status: 'captured' }),
    verifyRazorpayPayment: jest.fn().mockResolvedValue({ verified: true, payment: {} }),
    createPayment: jest.fn().mockResolvedValue({ paymentId: 'test-payment' }),
    verifyPayment: jest.fn().mockResolvedValue({ verified: true }),
    refundPayment: jest.fn().mockResolvedValue({}),
    getPayment: jest.fn().mockResolvedValue({}),
  })),
}));

// Mock FeeService
jest.mock('../src/services/fee/FeeService', () => {
  function MockFeeService(taxCalculator, platformFeeBps, platformGstin, placeOfSupply) {
    this.taxCalculator = taxCalculator;
    this.platformFeeBps = platformFeeBps;
    this.platformGstin = platformGstin;
    this.placeOfSupply = placeOfSupply;
  }
  MockFeeService.prototype.calculateFees = jest.fn().mockResolvedValue({
    platformFee: 100,
    buyerFee: 50,
    sellerFee: 50,
    cgst: 9,
    sgst: 9,
    igst: 0,
    totalTax: 18,
    totalFee: 200,
  });
  MockFeeService.prototype.getFee = jest.fn().mockResolvedValue(100);
  MockFeeService.prototype.collectFees = jest.fn().mockResolvedValue({});
  return { FeeService: MockFeeService };
});

// Mock CustodyAdapterFactory
jest.mock('../src/services/custody/CustodyAdapterFactory', () => {
  const mockOnChainAdapter = {
    listCredit: jest.fn().mockResolvedValue({ txHash: '0xmock', listingId: 1 }),
    buyCredit: jest.fn().mockResolvedValue({ txHash: '0xmock', tradeId: 'trade-1' }),
    cancelListing: jest.fn().mockResolvedValue({ txHash: '0xmock' }),
    getBalance: jest.fn().mockResolvedValue({ balance: 1000 }),
    getListing: jest.fn().mockResolvedValue({ price: 85000, amount: 100, seller: '0xseller' }),
    getTradeHistory: jest.fn().mockResolvedValue([]),
    getBalanceOf: jest.fn().mockResolvedValue(1000),
    approve: jest.fn().mockResolvedValue({ txHash: '0xapprove_hash' }),
    getAllowance: jest.fn().mockResolvedValue(1000000),
  };
  const mockLedgerAdapter = {
    listCredit: jest.fn().mockResolvedValue({ listingId: 1 }),
    buyCredit: jest.fn().mockResolvedValue({ tradeId: 'trade-1' }),
    cancelListing: jest.fn().mockResolvedValue({}),
    getBalance: jest.fn().mockResolvedValue({ balance: 1000 }),
    getListing: jest.fn().mockResolvedValue({ price: 85000, amount: 100, seller: '0xseller' }),
    getTradeHistory: jest.fn().mockResolvedValue([]),
    getBalanceOf: jest.fn().mockResolvedValue(1000),
  };
  return {
    CustodyAdapterFactory: {
      getAdapter: jest.fn((type) => type === 'onchain' ? mockOnChainAdapter : mockLedgerAdapter),
      getOnChainAdapter: jest.fn().mockReturnValue(mockOnChainAdapter),
      getLedgerAdapter: jest.fn().mockReturnValue(mockLedgerAdapter),
      isInitialized: jest.fn().mockReturnValue(true),
      getConfig: jest.fn().mockReturnValue({}),
    },
  };
});

// Mock ListingService
jest.mock('../src/services/listing/ListingService', () => ({
  ListingService: jest.fn().mockImplementation(() => ({
    createListing: jest.fn().mockResolvedValue({ listingId: 'test-listing' }),
    cancelListing: jest.fn().mockResolvedValue({}),
    getListing: jest.fn().mockResolvedValue({}),
    getUserListings: jest.fn().mockResolvedValue([]),
    getMarketListings: jest.fn().mockResolvedValue([]),
  })),
}));

// Mock CreditTransferService
jest.mock('../src/services/credit-transfer/CreditTransferService', () => ({
  CreditTransferService: jest.fn().mockImplementation(() => ({
    executeTransfer: jest.fn().mockResolvedValue({}),
    initiateTransfer: jest.fn().mockResolvedValue({}),
    completeTransfer: jest.fn().mockResolvedValue({}),
    getTransferStatus: jest.fn().mockResolvedValue({}),
  })),
}));

// Mock ReconciliationService
jest.mock('../src/services/reconciliation/ReconciliationService', () => ({
  ReconciliationService: jest.fn().mockImplementation(() => ({
    reconcile: jest.fn().mockResolvedValue({}),
    getReconciliationReport: jest.fn().mockResolvedValue({}),
  })),
}));

// Mock domain/types
jest.mock('../src/domain/types', () => ({
  getAvailableQuantity: (position) => position.owned_quantity - position.reserved_quantity,
  CustodyType: { LEDGER: 'ledger', ONCHAIN: 'onchain' },
  PaymentMode: { INR_WALLET: 'inr_wallet', RAZORPAY: 'razorpay', ETH: 'eth' },
  PaymentStatus: { PENDING: 'PENDING', AUTHORIZED: 'AUTHORIZED', CAPTURED: 'CAPTURED', SETTLED: 'SETTLED', FAILED: 'FAILED', REFUNDED: 'REFUNDED', REVERSED: 'REVERSED' },
  PaymentProvider: { RAZORPAY: 'razorpay', ETHEREUM: 'ethereum', INTERNAL: 'internal' },
  Currency: { INR: 'INR' },
  TradeSettlementState: { VALIDATED: 'VALIDATED', FUNDS_RESERVED: 'FUNDS_RESERVED', CREDITS_RESERVED: 'CREDITS_RESERVED', SETTLEMENT_PENDING: 'SETTLEMENT_PENDING', CREDIT_TRANSFER_SUBMITTED: 'CREDIT_TRANSFER_SUBMITTED', CREDIT_TRANSFER_CONFIRMED: 'CREDIT_TRANSFER_CONFIRMED', PAYMENT_SETTLED: 'PAYMENT_SETTLED', FEES_COLLECTED: 'FEES_COLLECTED', SELLER_PAID: 'SELLER_PAID', BUYER_CREDITED: 'BUYER_CREDITED', SETTLED: 'SETTLED', FAILED: 'FAILED' },
}));

// Mock db/pool
jest.mock('../db/pool', () => ({
  safeQuery: jest.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
  withTransaction: jest.fn((_, fn) => fn({ query: jest.fn().mockResolvedValue({ rows: [] }) })),
  query: jest.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
}));

// Mock services/pricing
jest.mock('../services/pricing', () => ({
  getEffectivePricePaise: jest.fn().mockResolvedValue(100000),
  getEffectiveBuyerFeeBps: jest.fn().mockResolvedValue(100),
  getEffectiveSellerFeeBps: jest.fn().mockResolvedValue(100),
  getAllEffectivePrices: jest.fn().mockResolvedValue({}),
  setPrice: jest.fn().mockResolvedValue({}),
  listPrices: jest.fn().mockResolvedValue([]),
  clearPricingCache: jest.fn(),
}));

// Mock routes/subscription
jest.mock('../routes/subscription', () => ({
  PLAN_CONFIG: {
    free: { label: 'Free', badge: 'Free', annual_paise: 0, buyer_fee_bps: 200, seller_fee_bps: 0, gas_fee_bps: 0, seats: 1, trial_days: 0 },
    starter: { label: 'Starter', badge: 'Starter', annual_paise: 500000, buyer_fee_bps: 100, seller_fee_bps: 100, gas_fee_bps: 0, seats: 3, trial_days: 14 },
    growth: { label: 'Growth', badge: 'Growth', annual_paise: 2000000, buyer_fee_bps: 75, seller_fee_bps: 75, gas_fee_bps: 0, seats: 10, trial_days: 14 },
    corporate: { label: 'Corporate', badge: 'Corporate', annual_paise: 10000000, buyer_fee_bps: 50, seller_fee_bps: 50, gas_fee_bps: 0, seats: null, trial_days: 14 },
  },
}));

// Mock services/cacheStrategy
jest.mock('../services/cacheStrategy', () => ({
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

console.log('[setup-files/typescript-mocks] TypeScript service mocks installed');