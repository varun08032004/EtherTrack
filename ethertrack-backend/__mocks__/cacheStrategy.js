// Mock for ../services/cacheStrategy
module.exports = {
  getOrSet: jest.fn(async (key, fn) => fn()),
  get: jest.fn().mockResolvedValue(null),
  set: jest.fn().mockResolvedValue(true),
  del: jest.fn().mockResolvedValue(true),
  invalidateEntity: jest.fn().mockResolvedValue(true),
  incrementPortfolioVersion: jest.fn().mockResolvedValue(undefined),
  KEYS: {
    kycStatus: (userId) => `kyc:status:${userId}`,
    userProfile: (userId) => `user:profile:${userId}`,
    userWallet: (userId) => `user:wallet:${userId}`,
    walletBalance: (userId) => `wallet:balance:${userId}`,
    portfolioCredits: (userId) => `portfolio:credits:${userId}`,
  },
  invalidateUserCache: jest.fn().mockResolvedValue(undefined),
};