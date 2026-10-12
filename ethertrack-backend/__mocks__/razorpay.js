// Mock for razorpay
const RazorpayMock = jest.fn().mockImplementation(() => ({
  orders: { create: jest.fn().mockResolvedValue({ id: 'order_test', amount: 10000, currency: 'INR', status: 'created' }) },
  payments: { fetch: jest.fn().mockResolvedValue({ id: 'pay_test', status: 'captured', amount: 10000, currency: 'INR' }) },
  utils: { verifyPaymentSignature: jest.fn().mockReturnValue(true) }
}));

module.exports = { default: RazorpayMock, __esModule: true, Razorpay: RazorpayMock };