// Mock types for testing
const mockTaxCalculator = {
  calculate: jest.fn((amount, party, context) => {
    const taxRate = 0.18;
    const totalTax = Math.round(amount * taxRate);
    // Auto-detect inter-state from GSTINs if not explicitly provided
    const buyerState = context?.buyerGstin?.substring(0, 2);
    const sellerState = context?.sellerGstin?.substring(0, 2);
    const isInterState = context?.isInterState ?? (buyerState && sellerState && buyerState !== sellerState);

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

module.exports = {
  // Enums
  CustodyType: { ONCHAIN: 'onchain', LEDGER: 'ledger' },
  Currency: { INR: 'INR', ETH: 'ETH' },
  ListingStatus: { ACTIVE: 'active', FILLED: 'filled', CANCELLED: 'cancelled', EXPIRED: 'expired' },
  TradeSettlementState: {
    CREATED: 'CREATED',
    VALIDATED: 'VALIDATED',
    FUNDS_RESERVED: 'FUNDS_RESERVED',
    CREDITS_RESERVED: 'CREDITS_RESERVED',
    SETTLEMENT_PENDING: 'SETTLEMENT_PENDING',
    CREDIT_TRANSFER_SUBMITTED: 'CREDIT_TRANSFER_SUBMITTED',
    CREDIT_TRANSFER_CONFIRMED: 'CREDIT_TRANSFER_CONFIRMED',
    PAYMENT_SETTLED: 'PAYMENT_SETTLED',
    FEES_COLLECTED: 'FEES_COLLECTED',
    SELLER_PAID: 'SELLER_PAID',
    BUYER_CREDITED: 'BUYER_CREDITED',
    SETTLED: 'SETTLED',
    FAILED: 'FAILED',
    CANCELLED: 'CANCELLED',
    EXPIRED: 'EXPIRED',
    REQUIRES_RECONCILIATION: 'REQUIRES_RECONCILIATION'
  },
  PaymentStatus: { PENDING: 'PENDING', AUTHORIZED: 'AUTHORIZED', CAPTURED: 'CAPTURED', SETTLED: 'SETTLED', FAILED: 'FAILED', REFUNDED: 'REFUNDED', REVERSED: 'REVERSED' },
  PaymentMode: { INR_WALLET: 'inr_wallet', RAZORPAY: 'razorpay', ETH: 'eth', RAZORPAY_TRANSFER: 'razorpay_transfer' },
  PaymentProvider: { RAZORPAY: 'razorpay', ETHEREUM: 'ethereum', INTERNAL: 'internal' },
  CreditTransferStatus: { PENDING: 'PENDING', SUBMITTED: 'SUBMITTED', CONFIRMED: 'CONFIRMED', FAILED: 'FAILED', REQUIRES_RECONCILIATION: 'REQUIRES_RECONCILIATION' },
  CreditTransferOperationType: { ESCROW_RELEASE: 'ESCROW_RELEASE', ERC1155_TRANSFER: 'ERC1155_TRANSFER', LEDGER_SELL: 'LEDGER_SELL', LEDGER_BUY: 'LEDGER_BUY', CUSTODY_WALLET_MOVE: 'CUSTODY_WALLET_MOVE' },
  FeeType: { BUYER_TRANSACTION_FEE: 'BUYER_TRANSACTION_FEE', SELLER_TRANSACTION_FEE: 'SELLER_TRANSACTION_FEE' },
  TaxType: { CGST_SGST: 'CGST_SGST', IGST: 'IGST' },
  SettlementOperationType: { VALIDATE: 'VALIDATE', RESERVE_FUNDS: 'RESERVE_FUNDS', RESERVE_CREDITS: 'RESERVE_CREDITS', SUBMIT_CHAIN: 'SUBMIT_CHAIN', CONFIRM_CHAIN: 'CONFIRM_CHAIN', SETTLE_PAYMENT: 'SETTLE_PAYMENT', COLLECT_FEES: 'COLLECT_FEES', PAY_SELLER: 'PAY_SELLER', CREDIT_BUYER: 'CREDIT_BUYER', COMPENSATE: 'COMPENSATE', RECONCILE: 'RECONCILE' },
  SettlementOperationContext: { BUYER: 'buyer', SELLER: 'seller', PLATFORM: 'platform', BOTH: 'both' },
  SettlementOperationStatus: { PENDING: 'PENDING', IN_PROGRESS: 'IN_PROGRESS', COMPLETED: 'COMPLETED', FAILED: 'FAILED', COMPENSATED: 'COMPENSATED' },
  BlockchainEventStatus: { PENDING: 'PENDING', PROCESSED: 'PROCESSED', FAILED: 'FAILED', DUPLICATE: 'DUPLICATE' },
  GHGScope: { SCOPE_1: 1, SCOPE_2: 2, SCOPE_3: 3 },

  // Type creators (for validation)
  CarbonAsset: jest.fn(),
  OwnershipPosition: jest.fn(),
  Listing: jest.fn(),
  CreditTransfer: jest.fn(),
  Trade: jest.fn(),
  Fee: jest.fn(),
  PlatformFee: jest.fn(),
  TaxBreakdown: jest.fn(),
  TaxContext: jest.fn(),
  SettlementOperation: jest.fn(),
  Payment: jest.fn(),
  PaymentIntent: jest.fn(),
  BlockchainEvent: jest.fn(),
  CreditSubmission: jest.fn(),
  Portfolio: jest.fn(),
  Project: jest.fn(),
  User: jest.fn(),

  // Functions
  defaultTaxCalculator: mockTaxCalculator,
  TaxCalculator: jest.fn(),
  isValidCustodyType: (v) => ['onchain', 'ledger'].includes(v),
  isValidCurrency: (v) => ['INR', 'ETH'].includes(v),
  isValidListingStatus: (v) => ['active', 'filled', 'cancelled', 'expired'].includes(v),
  isValidTradeSettlementState: (v) => ['CREATED', 'VALIDATED', 'FUNDS_RESERVED', 'CREDITS_RESERVED', 'SETTLEMENT_PENDING', 'CREDIT_TRANSFER_SUBMITTED', 'CREDIT_TRANSFER_CONFIRMED', 'PAYMENT_SETTLED', 'FEES_COLLECTED', 'SELLER_PAID', 'BUYER_CREDITED', 'SETTLED', 'FAILED', 'CANCELLED', 'EXPIRED', 'REQUIRES_RECONCILIATION'].includes(v),
  isValidPaymentStatus: (v) => ['PENDING', 'AUTHORIZED', 'CAPTURED', 'SETTLED', 'FAILED', 'REFUNDED', 'REVERSED'].includes(v),
  isValidPaymentMode: (v) => ['inr_wallet', 'razorpay', 'eth', 'razorpay_transfer'].includes(v)
};