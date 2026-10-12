// Mock for PaymentService

class PaymentService {
  constructor() {
    this.createRazorpayOrder = jest.fn().mockResolvedValue({ id: 'order_test', amount: 100000, currency: 'INR', status: 'created' });
    this.verifyRazorpayPayment = jest.fn().mockResolvedValue({ verified: true, paymentId: 'pay_test' });
    this.createRazorpayOrder = jest.fn().mockResolvedValue({ id: 'order_test', amount: 100000, currency: 'INR', status: 'created' });
    this.verifyRazorpayPayment = jest.fn().mockResolvedValue({ verified: true, paymentId: 'pay_test' });
    this.processInrWalletPayment = jest.fn().mockResolvedValue({ success: true, txHash: '0xinr_tx' });
    this.processEthPayment = jest.fn().mockResolvedValue({ success: true, txHash: '0xeth_tx' });
  }
}

module.exports = { PaymentService };