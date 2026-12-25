// Mock for ../src/services/custody/CustodyAdapterFactory
const mockOnChainAdapter = {
  listCredit: jest.fn().mockResolvedValue({ txHash: '0xmock', listingId: 1 }),
  buyCredit: jest.fn().mockResolvedValue({ txHash: '0xmock', tradeId: 'trade-1' }),
  cancelListing: jest.fn().mockResolvedValue({ txHash: '0xmock' }),
  getBalance: jest.fn().mockResolvedValue({ balance: 1000 }),
  getListing: jest.fn().mockResolvedValue({ price: 85000, amount: 100, seller: '0xseller' }),
  getTradeHistory: jest.fn().mockResolvedValue([]),
  getBalanceOf: jest.fn().mockResolvedValue(1000),
  approve: jest.fn().mockResolvedValue({ txHash: '0xapprove_hash' }),
  getAllowance: jest.fn().mockResolvedValue(1000000),
};
const mockLedgerAdapter = {
  listCredit: jest.fn().mockResolvedValue({ listingId: 1 }),
  buyCredit: jest.fn().mockResolvedValue({ tradeId: 'trade-1' }),
  cancelListing: jest.fn().mockResolvedValue({}),
  getBalance: jest.fn().mockResolvedValue({ balance: 1000 }),
  getListing: jest.fn().mockResolvedValue({ price: 85000, amount: 100, seller: '0xseller' }),
  getTradeHistory: jest.fn().mockResolvedValue([]),
  getBalanceOf: jest.fn().mockResolvedValue(1000),
};
module.exports = {
  CustodyAdapterFactory: {
    getAdapter: jest.fn((type) => type === 'onchain' ? mockOnChainAdapter : mockLedgerAdapter),
    getOnChainAdapter: jest.fn().mockReturnValue(mockOnChainAdapter),
    getLedgerAdapter: jest.fn().mockReturnValue(mockLedgerAdapter),
    isInitialized: jest.fn().mockReturnValue(true),
    getConfig: jest.fn().mockReturnValue({}),
  },
};