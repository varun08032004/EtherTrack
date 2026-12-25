// Debug test for moduleNameMapper
jest.mock('../../src/services/marketplace/orderBookService', () => ({
  OrderBookService: {
    orders: new Map(),
    async createOrder(orderData) {
      const orderId = `order_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      return { id: orderId, ...orderData, status: 'OPEN', createdAt: new Date() };
    },
    async matchOrder(orderId) { return { success: true, tradeId: `trade_${Date.now()}` }; },
    async cancelOrder(orderId) { return { success: true }; },
    async getOrderBook(listingId) { return { bids: [], asks: [] }; },
    async getUserOrders(userId) { return []; },
    async placeMarketOrder(params) {
      const orderId = `order_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      return {
        order_id: `order_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        filled_quantity: params.quantity,
        state: 'FILLED',
      };
    },
  },
}), { virtual: true });

const marketplaceRoutes = require('../routes/marketplace-orders');

test('moduleNameMapper works', () => {
  expect(true).toBe(true);
});