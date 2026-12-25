// Mock for ../listing/ListingService.js
export class ListingService {
  constructor();
  createListing(data: any): Promise<any>;
  cancelListing(listingId: string): Promise<any>;
  getListing(listingId: string): Promise<any>;
  getUserListings(userId: string): Promise<any>;
  getMarketListings(params?: any): Promise<any>;
}