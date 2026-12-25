// Mock for ../src/services/payment/PaymentService
module.exports = {
  PaymentService: jest.fn().mockImplementation(() => ({
    createRazorpayOrder: jest.fn().mockResolvedValue({ orderId: 'test-order', amount: 10000, currency: 'INR', paymentCapture: true }),
    captureRazorpayPayment: jest.fn().mockResolvedValue({}),
    fetchRazorpayPayment: jest.fn().mockResolvedValue({ status: 'captured' }),
    verifyRazorpayPayment: jest.fn().mockResolvedValue({ verified: true, payment: {} }),
    createPayment: jest.fn().mockResolvedValue({ paymentId: 'test-payment' }),
    verifyPayment: jest.fn().mockResolvedValue({ verified: true }),
    refundPayment: jest.fn().mockResolvedValue({}),
    getPayment: jest.fn().mockResolvedValue({}),
  })),
};