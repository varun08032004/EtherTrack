// Mock for ../src/services/trade/TradeService
module.exports = {
  TradeService: function TradeService() {
    this.checkoutOrder = jest.fn().mockResolvedValue({ tradeId: 'test-trade', paymentId: 'test-payment' });
    this.checkoutVerify = jest.fn().mockResolvedValue({ verified: true });
    this.walletCheckout = jest.fn().mockResolvedValue({ tradeId: 'test-trade' });
    this.recordEth = jest.fn().mockResolvedValue({});
    this.verifyOnChain = jest.fn().mockResolvedValue({ verified: true });
    this.getInvoice = jest.fn().mockResolvedValue({});
    this.hasInvoice = jest.fn().mockResolvedValue(false);
    this.history = jest.fn().mockResolvedValue([]);
    this.stats = jest.fn().mockResolvedValue({});
    this.myFees = jest.fn().mockResolvedValue({});
    this.ethRate = jest.fn().mockResolvedValue('2000');
    this.createTrade = jest.fn().mockResolvedValue({ tradeId: '00000000-0000-4000-8000-000000000000' }),
  },
};