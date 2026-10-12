// Mock for SettlementEngine

class SettlementEngine {
  constructor() {
    this.generateQuote = jest.fn();
    this.createTradeFromQuote = jest.fn();
    this.transitionToVALIDATED = jest.fn();
    this.transitionToFUNDS_RESERVED = jest.fn();
    this.transitionToCREDITS_RESERVED = jest.fn();
    this.transitionToSETTLEMENT_PENDING = jest.fn();
    this.transitionToCREDIT_TRANSFER_SUBMITTED = jest.fn();
    this.transitionToCREDIT_TRANSFER_CONFIRMED = jest.fn();
    this.transitionToPAYMENT_SETTLED = jest.fn();
    this.transitionToFEES_COLLECTED = jest.fn();
    this.transitionToSELLER_PAID = jest.fn();
    this.transitionToBUYER_CREDITED = jest.fn();
    this.transitionToSETTLED = jest.fn();
    this.compensateFailedTrade = jest.fn();
    this.getTrade = jest.fn();
    this.updateTradeState = jest.fn();
    this.getValidTransitions = (state) => {
      const transitions = {
        'CREATED': ['VALIDATED', 'CANCELLED', 'EXPIRED'],
        'VALIDATED': ['FUNDS_RESERVED', 'CANCELLED', 'EXPIRED'],
        'FUNDS_RESERVED': ['CREDITS_RESERVED', 'FAILED'],
        'CREDITS_RESERVED': ['SETTLEMENT_PENDING', 'FAILED'],
        'SETTLEMENT_PENDING': ['CREDIT_TRANSFER_SUBMITTED', 'FAILED'],
        'CREDIT_TRANSFER_SUBMITTED': ['CREDIT_TRANSFER_CONFIRMED', 'FAILED', 'REQUIRES_RECONCILIATION'],
        'CREDIT_TRANSFER_CONFIRMED': ['PAYMENT_SETTLED', 'FAILED', 'REQUIRES_RECONCILIATION'],
        'PAYMENT_SETTLED': ['FEES_COLLECTED', 'FAILED', 'REQUIRES_RECONCILIATION'],
        'FEES_COLLECTED': ['SELLER_PAID', 'FAILED', 'REQUIRES_RECONCILIATION'],
        'SELLER_PAID': ['BUYER_CREDITED', 'FAILED', 'REQUIRES_RECONCILIATION'],
        'BUYER_CREDITED': ['SETTLED', 'FAILED', 'REQUIRES_RECONCILIATION'],
        'SETTLED': [],
        'FAILED': ['REQUIRES_RECONCILIATION'],
        'CANCELLED': [],
        'EXPIRED': [],
        'REQUIRES_RECONCILIATION': ['SETTLED', 'FAILED']
      };
      return transitions[state] || [];
    };
  }

  generateQuote() {
    return Promise.resolve({
      quoteId: 'quote-test',
      listingId: 'listing-test',
      quantity: 100,
      executionPrice: 85000,
      currency: 'INR',
      buyerGross: 8500000,
      buyerFee: 42500,
      buyerTax: 7650,
      buyerTotalDebit: 8550150,
      sellerGross: 8500000,
      sellerFee: 42500,
      sellerTax: 7650,
      sellerNetCredit: 8449850,
      platformRevenue: 85000,
      platformTaxLiability: 15300,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      idempotencyKey: 'quote:test:123'
    });
  }

  createTradeFromQuote() {
    return Promise.resolve({
      trade_id: 'trade-test',
      listing_id: 'listing-test',
      buyer_id: 'buyer-test',
      seller_id: 'seller-test',
      asset_id: 'asset-test',
      seller_custody_type: 'onchain',
      buyer_custody_type: 'onchain',
      quantity: 100,
      execution_price: 85000,
      currency: 'ETH',
      buyer_gross: 8500000,
      seller_gross: 8500000,
      buyer_fee_bps: 50,
      seller_fee_bps: 50,
      payment_id: 'pay-test',
      credit_transfer_id: 'transfer-test',
      buyer_fee_id: 'fee-buyer-1',
      seller_fee_id: 'fee-seller-1',
      settlement_state: 'CREATED',
      idempotency_key: 'idem-test-1',
      created_at: new Date(),
      updated_at: new Date()
    });
  }

  transitionToVALIDATED() { return Promise.resolve(); }
  transitionToFUNDS_RESERVED() { return Promise.resolve(); }
  transitionToCREDITS_RESERVED() { return Promise.resolve(); }
  transitionToSETTLEMENT_PENDING() { return Promise.resolve(); }
  transitionToCREDIT_TRANSFER_SUBMITTED() { return Promise.resolve(); }
  transitionToCREDIT_TRANSFER_CONFIRMED() { return Promise.resolve(); }
  transitionToPAYMENT_SETTLED() { return Promise.resolve(); }
  transitionToFEES_COLLECTED() { return Promise.resolve(); }
  transitionToSELLER_PAID() { return Promise.resolve(); }
  transitionToBUYER_CREDITED() { return Promise.resolve(); }
  transitionToSETTLED() { return Promise.resolve(); }
  compensateFailedTrade() { return Promise.resolve(); }
  getTrade() { return Promise.resolve({}); }
  updateTradeState() { return Promise.resolve(); }
  
  getValidTransitions(state) {
    const transitions = {
      'CREATED': ['VALIDATED', 'CANCELLED', 'EXPIRED'],
      'VALIDATED': ['FUNDS_RESERVED', 'CANCELLED', 'EXPIRED'],
      'FUNDS_RESERVED': ['CREDITS_RESERVED', 'FAILED'],
      'CREDITS_RESERVED': ['SETTLEMENT_PENDING', 'FAILED'],
      'SETTLEMENT_PENDING': ['CREDIT_TRANSFER_SUBMITTED', 'FAILED'],
      'CREDIT_TRANSFER_SUBMITTED': ['CREDIT_TRANSFER_CONFIRMED', 'FAILED', 'REQUIRES_RECONCILIATION'],
      'CREDIT_TRANSFER_CONFIRMED': ['PAYMENT_SETTLED', 'FAILED', 'REQUIRES_RECONCILIATION'],
      'PAYMENT_SETTLED': ['FEES_COLLECTED', 'FAILED', 'REQUIRES_RECONCILIATION'],
      'FEES_COLLECTED': ['SELLER_PAID', 'FAILED', 'REQUIRES_RECONCILIATION'],
      'SELLER_PAID': ['BUYER_CREDITED', 'FAILED', 'REQUIRES_RECONCILIATION'],
      'BUYER_CREDITED': ['SETTLED', 'FAILED', 'REQUIRES_RECONCILIATION'],
      'SETTLED': [],
      'FAILED': ['REQUIRES_RECONCILIATION'],
      'CANCELLED': [],
      'EXPIRED': [],
      'REQUIRES_RECONCILIATION': ['SETTLED', 'FAILED']
    };
    return transitions[state] || [];
  }
}

module.exports = { SettlementEngine };