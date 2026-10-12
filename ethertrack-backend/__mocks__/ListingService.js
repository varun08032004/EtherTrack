// Mock for ListingService

class ListingService {
  constructor() {
    this.createListing = jest.fn().mockResolvedValue({ listingId: 'mock-listing' });
    this.cancelListing = jest.fn().mockResolvedValue(undefined);
    this.getListing = jest.fn().mockResolvedValue(null);
    this.getUserListings = jest.fn().mockResolvedValue([]);
    this.getMarketListings = jest.fn().mockResolvedValue([]);
  }

  async createListing(input) {
    return this.createListing(input);
  }

  async cancelListing(listingId, userId) {
    return this.cancelListing(listingId, userId);
  }

  async getListing(id) {
    return this.getListing(id);
  }

  async getUserListings(userId, options) {
    return this.getUserListings(userId, options);
  }

  async getMarketListings(params) {
    return this.getMarketListings(params);
  }
}

module.exports = { ListingService };