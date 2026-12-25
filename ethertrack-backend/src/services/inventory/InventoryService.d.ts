// Mock for ../inventory/InventoryService.js
export interface InventoryService {
  getAvailableCredits(params?: any): Promise<any[]>;
  reserveCredits(data: any): Promise<any>;
  releaseCredits(reservationId: string): Promise<any>;
  transferCredits(data: any): Promise<any>;
  getUserInventory(userId: string): Promise<any[]>;
  getBatchBalance(batchId: string): Promise<number>;
  commitReservation(reservationId: string): Promise<any>;
}

export const inventoryService: InventoryService;