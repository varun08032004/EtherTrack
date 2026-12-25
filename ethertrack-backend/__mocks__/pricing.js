// Mock for ../services/pricing.js
module.exports = {
  getEffectiveBuyerFeeBps: jest.fn().mockResolvedValue(50),
  getEffectiveSellerFeeBps: jest.fn().mockResolvedValue(50),
};