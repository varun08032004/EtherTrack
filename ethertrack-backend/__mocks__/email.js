// __mocks__/email.js
const generateOTP = () => Math.floor(100000 + Math.random() * 900000).toString();

module.exports = {
  generateOTP,
  sendCreditSubmittedEmail: jest.fn().mockResolvedValue(true),
  sendListingConfirmedEmail: jest.fn().mockResolvedValue(true),
  sendDelistingConfirmedEmail: jest.fn().mockResolvedValue(true),
  sendPaymentFailedEmail: jest.fn().mockResolvedValue(true),
  sendPlanSelectedEmail: jest.fn().mockResolvedValue(true),
  sendSubscriptionCancelledEmail: jest.fn().mockResolvedValue(true),
  sendKycApprovedEmail: jest.fn().mockResolvedValue(true),
  sendKycRejectedEmail: jest.fn().mockResolvedValue(true),
  sendWalletWithdrawalEmail: jest.fn().mockResolvedValue(true),
  sendVerificationEmail: jest.fn().mockResolvedValue(true),
  sendWelcomeEmail: jest.fn().mockResolvedValue(true),
  sendPasswordChangedEmail: jest.fn().mockResolvedValue(true),
};