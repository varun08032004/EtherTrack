// Mock for CreditTransferService

class CreditTransferService {
  constructor() {
    this.executeTransfer = jest.fn().mockResolvedValue([
      { operationId: 'op-test', type: 'TEST_TRANSFER', status: 'CONFIRMED' }
    ]);
    this.getTransfer = jest.fn().mockResolvedValue(null);
    this.getTransfersByTrade = jest.fn().mockResolvedValue([]);
  }

  async executeTransfer(trade) {
    return this.executeTransfer(trade);
  }

  async getTransfer(transferId) {
    return this.getTransfer(transferId);
  }

  async getTransfersByTrade(tradeId) {
    return this.getTransfersByTrade(tradeId);
  }
}

module.exports = { CreditTransferService };