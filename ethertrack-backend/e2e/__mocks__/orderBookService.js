// Mock for ../src/services/marketplace/orderBookService
module.exports = {
  OrderBookService: {
    orders: new Map(),
    createOrder: function(orderData) {
      var orderId = 'order_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
      return Promise.resolve({ id: orderId, ...orderData, status: 'OPEN', createdAt: new Date() });
    },
    matchOrder: function(orderId) { return Promise.resolve({ success: true, tradeId: 'trade_' + Date.now() }); },
    cancelOrder: function(orderId) { return Promise.resolve({ success: true }); },
    getOrderBook: function(listingId) { return Promise.resolve({ bids: [], asks: [] }); },
    getUserOrders: function(userId) { return Promise.resolve([]); },
    placeMarketOrder: function(params) {
      var orderId = 'order_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
      return Promise.resolve({
        order_id: 'order_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
        filled_quantity: params.quantity,
        state: 'FILLED',
      });
    },
  },
};