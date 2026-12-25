// Mock for ../src/services/payment/PaymentService
module.exports = {
  PaymentService: function PaymentService() {
    this.createRazorpayOrder = jest.fn().mockResolvedValue({ orderId: 'test-order', amount: 10000, currency: 'INR', paymentCapture: true });
    this.captureRazorpayPayment = jest.fn().mockResolvedValue({});
    this.fetchRazorpayPayment = jest.fn().mockResolvedValue({ status: 'captured' });
    this.verifyRazorpayPayment = jest.fn().mockResolvedValue({ verified: true, payment: {} });
    this.createPayment = jest.fn().mockResolvedValue({ paymentId: 'test-payment' });
    this.verifyPayment = jest.fn().mockResolvedValue({ verified: true });
    this.refundPayment = jest.fn().mockResolvedValue({});
    this.getPayment = jest.fn().mockResolvedValue({});
  },
};