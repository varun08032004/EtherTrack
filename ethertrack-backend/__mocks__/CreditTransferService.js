// Mock for ../src/services/credit-transfer/CreditTransferService
module.exports = {
  CreditTransferService: jest.fn().mockImplementation(() => ({
    executeTransfer: jest.fn().mockResolvedValue({}),
    initiateTransfer: jest.fn().mockResolvedValue({}),
    completeTransfer: jest.fn().mockResolvedValue({}),
    getTransferStatus: jest.fn().mockResolvedValue({}),
  })),
};