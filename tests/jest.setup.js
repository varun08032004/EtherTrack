// Mock ethers providers before any imports
jest.mock('ethers', () => ({
  JsonRpcProvider: jest.fn().mockImplementation(() => ({
    getNetwork: jest.fn().mockResolvedValue({ chainId: 11155111, name: 'sepolia' }),
    getBlockNumber: jest.fn().mockResolvedValue(12345678),
    on: jest.fn(),
    removeAllListeners: jest.fn(),
  })),
  Contract: jest.fn().mockImplementation(() => ({
    on: jest.fn(),
    removeAllListeners: jest.fn(),
  })),
  Wallet: jest.fn().mockImplementation(() => ({
    address: '0x1234567890123456789012345678901234567890',
    connect: jest.fn().mockReturnThis(),
  })),
  ethers: {
    JsonRpcProvider: jest.fn().mockImplementation(() => ({
      getNetwork: jest.fn().mockResolvedValue({ chainId: 11155111, name: 'sepolia' }),
      getBlockNumber: jest.fn().mockResolvedValue(12345678),
      on: jest.fn(),
      removeAllListeners: jest.fn(),
    })),
    Contract: jest.fn().mockImplementation(() => ({
      on: jest.fn(),
      removeAllListeners: jest.fn(),
    })),
    Wallet: jest.fn().mockImplementation(() => ({
      address: '0x1234567890123456789012345678901234567890',
      connect: jest.fn().mockReturnThis(),
    })),
  },
}), { virtual: true });

// Set required environment variables before importing app
process.env.ALCHEMY_RPC = process.env.ALCHEMY_RPC || 'https://eth-sepolia.g.alchemy.com/v2/mock-key';
process.env.PINATA_API_KEY = process.env.PINATA_API_KEY || 'mock-key';
process.env.PINATA_SECRET_KEY = process.env.PINATA_SECRET_KEY || 'mock-secret';
process.env.KYC_REGISTRY_ADDRESS = process.env.KYC_REGISTRY_ADDRESS || '0x1234567890123456789012345678901234567890';
process.env.RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || 'rzp_test_mock';
process.env.RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || 'mock-secret';
process.env.RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET || 'mock-webhook-secret';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-key-min-32-chars-long';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'test-refresh-secret-min-32-chars-long';
process.env.TOTP_ENCRYPTION_KEY = process.env.TOTP_ENCRYPTION_KEY || '1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef';
process.env.RESEND_API_KEY = process.env.RESEND_API_KEY || 're_mock_key';
process.env.COOKIE_SECRET = process.env.COOKIE_SECRET || 'test-cookie-secret-min-32-chars-long';
process.env.SMTP_HOST = process.env.SMTP_HOST || 'smtp.gmail.com';
process.env.SMTP_USER = process.env.SMTP_USER || 'mock@test.com';
process.env.SMTP_PASS = process.env.SMTP_PASS || 'mock-pass';
process.env.SMTP_FROM = process.env.SMTP_FROM || 'noreply@test.com';
process.env.ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@ethertrack.com';
process.env.FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';
process.env.BASE_URL = process.env.BASE_URL || 'http://localhost:5000';
process.env.ERP_CREDS_KEY = process.env.ERP_CREDS_KEY || 'bW9ja19lcnBfY3JlZHNfa2V5XzMyX2J5dGVzX2Jhc2U2NA==';
process.env.CHAIN_SIGNER_PRIVATE_KEY = process.env.CHAIN_SIGNER_PRIVATE_KEY || '0x1234567890123456789012345678901234567890123456789012345678901234';
process.env.SIGNER_WALLET = process.env.SIGNER_WALLET || '0x1234567890123456789012345678901234567890';
process.env.POLYGON_RPC_URL = process.env.POLYGON_RPC_URL || 'https://polygon-rpc.com';
process.env.POLYGON_NETWORK = process.env.POLYGON_NETWORK || 'sepolia';
process.env.COMPANY_USER_ID = process.env.COMPANY_USER_ID || '00000000-0000-0000-0000-000000000001';
process.env.COMPANY_FUND_ACCOUNT_ID = process.env.COMPANY_FUND_ACCOUNT_ID || '00000000-0000-0000-0000-000000000001';
process.env.PLATFORM_SYNC_CORPORATE_WRITE_TOKEN = process.env.PLATFORM_SYNC_CORPORATE_WRITE_TOKEN || 'mock-token';
process.env.PLATFORM_SYNC_COUPON_WRITE_TOKEN = process.env.PLATFORM_SYNC_COUPON_WRITE_TOKEN || 'mock-token';
process.env.PLATFORM_SYNC_PRICING_WRITE_TOKEN = process.env.PLATFORM_SYNC_PRICING_WRITE_TOKEN || 'mock-token';
process.env.ETH_INR_FALLBACK = process.env.ETH_INR_FALLBACK || '85.00';
process.env.DATABASE_READ_URL = process.env.DATABASE_READ_URL || '';
process.env.CHAIN_ID = process.env.CHAIN_ID || '11155111';
process.env.CUSTODY_WALLET_PRIVATE_KEY = process.env.CUSTODY_WALLET_PRIVATE_KEY || '0x1234567890123456789012345678901234567890123456789012345678901234';
process.env.CREDIT_TOKEN_ADDRESS = process.env.CREDIT_TOKEN_ADDRESS || '0x1234567890123456789012345678901234567890';
process.env.MARKETPLACE_ADDRESS = process.env.MARKETPLACE_ADDRESS || '0x1234567890123456789012345678901234567890';
process.env.USDC_ADDRESS = process.env.USDC_ADDRESS || '0x1234567890123456789012345678901234567890';
process.env.CARBON_CREDIT_TOKEN_ADDRESS = process.env.CARBON_CREDIT_TOKEN_ADDRESS || '0x1234567890123456789012345678901234567890';
process.env.KYC_REGISTRY_ADDRESS = process.env.KYC_REGISTRY_ADDRESS || '0x1234567890123456789012345678901234567890';
process.env.CREDIT_LEDGER_ADDRESS = process.env.CREDIT_LEDGER_ADDRESS || '0x1234567890123456789012345678901234567890';
process.env.CUSTODY_WALLET_ADDRESS = process.env.CUSTODY_WALLET_ADDRESS || '0x1234567890123456789012345678901234567890';
process.env.ETHERTRACK_CUSTODY_PRIVATE_KEY = process.env.ETHERTRACK_CUSTODY_PRIVATE_KEY || '0x1234567890123456789012345678901234567890123456789012345678901234';
process.env.MINTER_WALLET_ADDRESS = process.env.MINTER_WALLET_ADDRESS || '0x1234567890123456789012345678901234567890';
process.env.MINTER_PRIVATE_KEY = process.env.MINTER_PRIVATE_KEY || '0x1234567890123456789012345678901234567890123456789012345678901234';