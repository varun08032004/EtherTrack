// Mock for ../src/services/reconciliation/ReconciliationService
module.exports = {
  ReconciliationService: jest.fn().mockImplementation(() => ({
    reconcile: jest.fn().mockResolvedValue({}),
    getReconciliationReport: jest.fn().mockResolvedValue({}),
  })),
};