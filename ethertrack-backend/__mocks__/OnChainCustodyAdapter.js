// Mock for OnChainCustodyAdapter

class OnChainCustodyAdapter {
  constructor(config) {
    this.config = config;
    this.custodyType = 'onchain';
    this.provider = null;
    this.custodyWallet = null;
    this.minterWallet = null;
    this.marketplace = null;
    this.token = null;
    this.kyc = null;
  }

  async getOwnedBalance(userId, assetId) {
    return 1000;
  }

  async reserveCredits(userId, assetId, quantity, purpose) {
    return Promise.resolve();
  }

  async releaseReservation(userId, assetId, quantity) {
    return Promise.resolve();
  }

  async listCredit(userId, assetId, quantity, pricePerUnit, pricePerUnitInr, durationDays) {
    return { txHash: '0xmock', listingId: 1 };
  }

  async buyCredit(userId, assetId, quantity, pricePerUnit, pricePerUnitInr, tradeId, paymentMode) {
    return { txHash: '0xmock', tradeId: 'trade-1' };
  }

  async cancelListing(userId, assetId, listingId) {
    return { txHash: '0xmock' };
  }

  async settleINRTrade(listingId, buyerId, amount, priceInr, tradeId, payMode, timestamp) {
    return { txHash: '0xmock', wait: () => Promise.resolve({ status: 1 }) };
  }

  async buyCredit(userId, assetId, quantity) {
    return { txHash: '0xmock', wait: () => Promise.resolve({ status: 1 }) };
  }

  async getBalance(userId, assetId) {
    return 1000;
  }

  async getListing(listingId) {
    return { price: 85000, amount: 100, seller: '0xseller' };
  }

  async getTradeHistory(userId) {
    return [];
  }

  async getBalanceOf(userId, tokenId) {
    return 1000;
  }

  async approve(userId, assetId, amount) {
    return { txHash: '0xapprove_hash' };
  }

  async getAllowance(userId, assetId) {
    return 1000000;
  }
}

module.exports = { OnChainCustodyAdapter };