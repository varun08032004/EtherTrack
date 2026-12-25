// Mock for ../src/services/marketplace/orderBookService
module.exports = {
  OrderBookService: class OrderBookService {
    constructor() { this.orders = new Map(); }
    async createOrder(orderData) {
      const orderId = `order_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      return { id: orderId, ...orderData, status: 'OPEN', createdAt: new Date() };
    }
    async matchOrder(orderId) { return { success: true, tradeId: `trade_${Date.now()}` }; }
    async cancelOrder(orderId) { return { success: true }; }
    async getOrderBook(listingId) { return { bids: [], asks: [] }; }
    async getUserOrders(userId) { return []; }
  },
};