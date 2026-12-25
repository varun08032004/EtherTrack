// Mock for ../src/services/listing/ListingService
module.exports = {
  ListingService: function ListingService() {
    this.createListing = jest.fn().mockResolvedValue({ listingId: 'test-listing' });
    this.cancelListing = jest.fn().mockResolvedValue({});
    this.getListing = jest.fn().mockResolvedValue({});
    this.getUserListings = jest.fn().mockResolvedValue([]);
    this.getMarketListings = jest.fn().mockResolvedValue([]);
  },
};