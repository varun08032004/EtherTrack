// Mock for blockchain service

class CarbonCreditToken {
  constructor() {
    this.mint = jest.fn().mockResolvedValue({ txHash: '0xmint_hash', tokenId: 1 });
    this.list = jest.fn().mockResolvedValue({ txHash: '0xlist_hash', listingId: 1 });
    this.delist = jest.fn().mockResolvedValue({ txHash: '0xdelist_hash' });
    this.retire = jest.fn().mockResolvedValue({ txHash: '0xretire_hash', certificateId: 'CERT-1' });
    this.buy = jest.fn().mockResolvedValue({ txHash: '0xbuy_hash', tradeId: 'trade-1' });
    this.getBalance = jest.fn().mockResolvedValue({ balance: 1000 });
    this.getListing = jest.fn().mockResolvedValue({ price: 85000, amount: 100, seller: '0xseller' });
    this.getTradeHistory = jest.fn().mockResolvedValue([]);
    this.getBalanceOf = jest.fn().mockResolvedValue(1000);
    this.approve = jest.fn().mockResolvedValue({ txHash: '0xapprove_hash' });
    this.getAllowance = jest.fn().mockResolvedValue(1000000);
  }

  static init() {
    console.log('Blockchain initialized (mock)');
  }
}

module.exports = { CarbonCreditToken };