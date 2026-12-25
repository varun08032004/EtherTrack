// TypeScript test setup - mocks services after module resolution
// This runs AFTER the test environment is set up but BEFORE tests execute

console.log('[jest.setup.typescript] Setting up TypeScript test mocks');

// Mock the problematic TypeScript services that have import issues
// Use paths relative to project root (where jest runs)
jest.mock('./src/services/marketplace/orderBookService', () => ({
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

jest.mock('./src/services/inventory/InventoryService', () => ({
  inventoryService: {
    getAvailableCredits: jest.fn().mockResolvedValue([]),
    reserveCredits: jest.fn().mockResolvedValue({ success: true }),
    releaseCredits: jest.fn().mockResolvedValue({ success: true }),
    transferCredits: jest.fn().mockResolvedValue({ success: true }),
    getUserInventory: jest.fn().mockResolvedValue([]),
    getBatchBalance: jest.fn().mockResolvedValue(1000),
  },
}));

jest.mock('./src/services/settlement/SettlementEngine', () => ({
  SettlementEngine: jest.fn().mockImplementation(() => ({
    generateQuote: jest.fn(),
    createTradeFromQuote: jest.fn(),
    transitionToVALIDATED: jest.fn(),
    transitionToFUNDS_RESERVED: jest.fn(),
    transitionToCREDITS_RESERVED: jest.fn(),
    transitionToSETTLEMENT_PENDING: jest.fn(),
    transitionToCREDIT_TRANSFER_SUBMITTED: jest.fn(),
    transitionToCREDIT_TRANSFER_CONFIRMED: jest.fn(),
    transitionToPAYMENT_SETTLED: jest.fn(),
    transitionToFEES_COLLECTED: jest.fn(),
    transitionToSELLER_PAID: jest.fn(),
    transitionToBUYER_CREDITED: jest.fn(),
    transitionToSETTLED: jest.fn(),
    compensateFailedTrade: jest.fn(),
    getTrade: jest.fn(),
    updateTradeState: jest.fn(),
  })),
}));

jest.mock('./src/services/trade/TradeService', () => ({
  TradeService: jest.fn().mockImplementation(() => ({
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
    ethRate: jest.fn(),
  })),
}));

jest.mock('./src/services/payment/PaymentService', () => ({
  PaymentService: jest.fn().mockImplementation(() => ({
    createPayment: jest.fn(),
    verifyPayment: jest.fn(),
    refundPayment: jest.fn(),
  })),
}));

jest.mock('./src/services/fee/FeeService', () => {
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
});

jest.mock('./src/services/custody/CustodyAdapterFactory', () => {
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
}));

jest.mock('./src/services/listing/ListingService', () => ({
  ListingService: jest.fn().mockImplementation(() => ({
    createListing: jest.fn(),
    cancelListing: jest.fn(),
    getListing: jest.fn(),
    getUserListings: jest.fn(),
    getMarketListings: jest.fn(),
  })),
}));

jest.mock('./src/services/credit-transfer/CreditTransferService', () => ({
  CreditTransferService: jest.fn().mockImplementation(() => ({
    initiateTransfer: jest.fn(),
    completeTransfer: jest.fn(),
    getTransferStatus: jest.fn(),
  })),
}));

jest.mock('./src/services/reconciliation/ReconciliationService', () => ({
  ReconciliationService: jest.fn().mockImplementation(() => ({
    reconcile: jest.fn(),
    getReconciliationReport: jest.fn(),
  })),
}));

jest.mock('./domain/types', () => ({
  defaultTaxCalculator: {
    calculate: jest.fn((amount) => ({
      taxableAmount: amount,
      taxRate: 0.18,
      cgst: Math.round(amount * 0.09),
      sgst: Math.round(amount * 0.09),
      igst: 0,
      totalTax: Math.round(amount * 0.18),
      hsCode: '999799',
    })),
  },
  TaxCalculator: jest.fn(),
}));

console.log('[jest.setup.typescript] TypeScript test mocks configured');