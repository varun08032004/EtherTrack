// Mock for TradeService

class TradeService {
  constructor(settlementEngine, listingService) {
    this.settlementEngine = settlementEngine;
    this.listingService = listingService;
  }

  checkoutOrder = jest.fn().mockResolvedValue({ orderId: 'order-test', amount: 100000, keyId: 'rzp_test_key' });
  checkoutVerify = jest.fn().mockResolvedValue({ success: true, tradeId: 'trade-test' });
  walletCheckout = jest.fn().mockResolvedValue({ success: true });
  recordEth = jest.fn().mockResolvedValue({ txHash: '0xeth_tx' });
  verifyOnChain = jest.fn().mockResolvedValue(true);
  getInvoice = jest.fn().mockResolvedValue({ invoiceId: 'inv-test' });
  hasInvoice = jest.fn().mockResolvedValue(false);
  history = jest.fn().mockResolvedValue({ trades: [], total: 0 });
  stats = jest.fn().mockResolvedValue({});
  myFees = jest.fn().mockResolvedValue({});
  ethRate = jest.fn().mockResolvedValue(85.00);
}

module.exports = { TradeService };