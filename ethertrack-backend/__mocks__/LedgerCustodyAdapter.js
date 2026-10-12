// Mock for LedgerCustodyAdapter

class LedgerCustodyAdapter {
  constructor(config) {
    this.config = config;
    this.custodyType = 'ledger';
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
    return { listingId: 1 };
  }

  async buyCredit(userId, assetId, quantity, pricePerUnit, pricePerUnitInr, tradeId) {
    return { tradeId: 'trade-1' };
  }

  async cancelListing(userId, assetId, listingId) {
    return {};
  }

  async getBalance(userId, assetId) {
    return { balance: 1000 };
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

  async executeSell(transferId, sellerId, assetId, quantity, options) {
    return { status: 'CONFIRMED' };
  }

  async executeBuy(transferId, buyerId, assetId, quantity, options) {
    return { status: 'CONFIRMED' };
  }

  async verifyBalance(userId, tokenId) {
    return { matches: true, onChain: 1000, db: 1000 };
  }
}

module.exports = { LedgerCustodyAdapter };