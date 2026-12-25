// Mock for ../src/services/inventory/InventoryService
module.exports = {
  inventoryService: {
    getAvailableCredits: jest.fn().mockResolvedValue([]),
    reserveCredits: jest.fn().mockResolvedValue({ success: true, reservationId: 'test-reservation' }),
    releaseCredits: jest.fn().mockResolvedValue({ success: true }),
    transferCredits: jest.fn().mockResolvedValue({ success: true }),
    getUserInventory: jest.fn().mockResolvedValue([]),
    getBatchBalance: jest.fn().mockResolvedValue(1000),
    commitReservation: jest.fn().mockResolvedValue({ transferId: 'test-transfer', sellerDeducted: 100, buyerCredited: 100, operations: [] }),
  },
};