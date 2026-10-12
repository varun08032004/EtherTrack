// Mock for PortfolioService

class PortfolioService {
  constructor() {
    this.getPortfolio = jest.fn().mockResolvedValue({ credits: [] });
    this.getPortfolioCredits = jest.fn().mockResolvedValue([]);
    this.listCredit = jest.fn().mockResolvedValue({ listingId: 'listing-test', listingIdOnchain: 1, txHash: '0xlist_hash' });
    this.delistCredit = jest.fn().mockResolvedValue({ txHash: '0xdelist_hash', creditsReturned: 100 });
    this.retireCredit = jest.fn().mockResolvedValue({ success: true, certificateId: 'CERT-1', txHash: '0xretire_hash', retiredQuantity: 100 });
    this.getLedgerCredits = jest.fn().mockResolvedValue([]);
    this.syncLedgerBalance = jest.fn().mockResolvedValue(undefined);
    this.getWatchlist = jest.fn().mockResolvedValue([]);
    this.addToWatchlist = jest.fn().mockResolvedValue(undefined);
    this.removeFromWatchlist = jest.fn().mockResolvedValue(undefined);
  }

  async getPortfolio(userId) {
    return this.getPortfolio(userId);
  }

  async getPortfolioCredits(userId) {
    return this.getPortfolioCredits(userId);
  }

  async listCredit(tokenId, batchId, amount, priceInINR, durationDays) {
    return this.listCredit(tokenId, batchId, amount, priceInINR, durationDays);
  }

  async delistCredit(listingId) {
    return this.delistCredit(listingId);
  }

  async retireCredit(tokenId, amount, options) {
    return this.retireCredit(tokenId, amount, options);
  }

  async getPortfolioCredits(userId) {
    return this.getPortfolioCredits(userId);
  }

  async getLedgerCredits(userId) {
    return this.getLedgerCredits(userId);
  }

  async syncLedgerBalance(userId) {
    return this.syncLedgerBalance(userId);
  }

  async getWatchlist(userId) {
    return this.getWatchlist(userId);
  }

  async addToWatchlist(userId, listingId) {
    return this.addToWatchlist(userId, listingId);
  }

  async removeFromWatchlist(userId, listingId) {
    return this.removeFromWatchlist(userId, listingId);
  }
}

module.exports = { PortfolioService };