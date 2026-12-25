// Mock firebase-admin for testing
const mockAuth = {
  createUser: jest.fn().mockResolvedValue({ uid: 'test-uid-' + Date.now() }),
  updateUser: jest.fn().mockResolvedValue({}),
  verifyIdToken: jest.fn().mockResolvedValue({ 
    uid: 'test-uid', 
    email: 'test@test.example.com', 
    email_verified: true,
    firebase: { sign_in_provider: 'password' }
  }),
};

module.exports = {
  initializeApp: jest.fn(),
  apps: [],
  auth: () => mockAuth,
  credential: {
    cert: jest.fn(),
    applicationDefault: jest.fn(),
  },
};