export default {
  testEnvironment: 'node',
  roots: ['<rootDir>/src/tests'],
  testMatch: ['**/*.test.js'],
  setupFilesAfterEnv: ['<rootDir>/src/tests/setup.js'],
  moduleFileExtensions: ['js', 'json', 'ts', 'tsx'],
  transform: {
    '^.+\\.(ts|tsx|js|jsx)$': '<rootDir>/noTransform.js'
  },
  transformIgnorePatterns: [
    '/node_modules/(?!(@upstash/redis|ethers|uuid|@supabase/supabase-js|@opentelemetry/.*|uuid).*)'
  ],
moduleNameMapper: {
    '^(\\.{1,2}/.*)\\.js$': '$1',
    // Match the exact require strings used in test files - use a simpler catch-all
    '^.*FeeService$': '<rootDir>/__mocks__/FeeService.js',
    '^.*SettlementEngine$': '<rootDir>/__mocks__/SettlementEngine.js',
    '^.*CustodyAdapterFactory$': '<rootDir>/__mocks__/custodyAdapterFactory.js',
    '^.*ListingService$': '<rootDir>/__mocks__/ListingService.js',
    '^.*TradeService$': '<rootDir>/__mocks__/TradeService.js',
    '^.*PaymentService$': '<rootDir>/__mocks__/PaymentService.js',
    '^.*CreditTransferService$': '<rootDir>/__mocks__/CreditTransferService.js',
    '^.*types$': '<rootDir>/__mocks__/types.js',
    '^.*pool$': '<rootDir>/__mocks__/pool.js',
    '^.*circuitBreaker$': '<rootDir>/__mocks__/circuitBreaker.js',
    '^.*advisoryLock$': '<rootDir>/__mocks__/advisoryLock.js',
    '^.*blockchain$': '<rootDir>/__mocks__/blockchain.js',
    '^.*email$': '<rootDir>/__mocks__/email.js',
    '^.*ipfs$': '<rootDir>/__mocks__/ipfs.js',
    // Package imports
    '^@supabase/supabase-js$': '<rootDir>/__mocks__/supabase.js',
    '^uuid$': '<rootDir>/__mocks__/uuid.js',
    '^ethers$': '<rootDir>/__mocks__/ethers.js',
    '^pg$': '<rootDir>/__mocks__/pg.js',
    '^razorpay$': '<rootDir>/__mocks__/razorpay.js',
    // Map .js imports to .js files for ESM
    '^(.*)\\.js$': '$1.js',
    // DEBUG: Catch all to see if moduleNameMapper works
    '^(.*)$': '<rootDir>/__mocks__/catchAll.js'
  },
  collectCoverageFrom: [
    'src/services/**/*.ts',
    '!src/services/**/*.test.ts',
    '!src/tests/**'
  ],
  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'lcov', 'html'],
  testTimeout: 30000,
  verbose: true,
  projects: [
    {
      displayName: 'unit',
      testMatch: ['<rootDir>/src/tests/unit/**/*.test.js'],
      setupFilesAfterEnv: ['<rootDir>/src/tests/setup.js'],
      transform: {
        '^.+\\.(ts|tsx|js|jsx)$': '<rootDir>/noTransform.js'
      },
      moduleNameMapper: {
        '^.*FeeService$': '<rootDir>/__mocks__/FeeService.js',
        '^.*SettlementEngine$': '<rootDir>/__mocks__/SettlementEngine.js',
        '^.*CustodyAdapterFactory$': '<rootDir>/__mocks__/custodyAdapterFactory.js',
        '^.*ListingService$': '<rootDir>/__mocks__/ListingService.js',
        '^.*TradeService$': '<rootDir>/__mocks__/TradeService.js',
        '^.*PaymentService$': '<rootDir>/__mocks__/PaymentService.js',
        '^.*CreditTransferService$': '<rootDir>/__mocks__/CreditTransferService.js',
        '^.*types$': '<rootDir>/__mocks__/types.js',
        '^.*pool$': '<rootDir>/__mocks__/pool.js',
        '^.*circuitBreaker$': '<rootDir>/__mocks__/circuitBreaker.js',
        '^.*advisoryLock$': '<rootDir>/__mocks__/advisoryLock.js',
        '^.*blockchain$': '<rootDir>/__mocks__/blockchain.js',
        '^.*email$': '<rootDir>/__mocks__/email.js',
        '^.*ipfs$': '<rootDir>/__mocks__/ipfs.js',
        '^@supabase/supabase-js$': '<rootDir>/__mocks__/supabase.js',
        '^uuid$': '<rootDir>/__mocks__/uuid.js',
        '^ethers$': '<rootDir>/__mocks__/ethers.js',
        '^pg$': '<rootDir>/__mocks__/pg.js',
        '^razorpay$': '<rootDir>/__mocks__/razorpay.js',
        '^(.*)\\.js$': '$1.js'
      }
    },
    {
      displayName: 'integration',
      testMatch: ['<rootDir>/src/tests/integration/**/*.test.js'],
      setupFilesAfterEnv: ['<rootDir>/src/tests/setup.js'],
      transform: {
        '^.+\\.(ts|tsx|js|jsx)$': '<rootDir>/noTransform.js'
      },
      moduleNameMapper: {
        '^.*FeeService$': '<rootDir>/__mocks__/FeeService.js',
        '^.*SettlementEngine$': '<rootDir>/__mocks__/SettlementEngine.js',
        '^.*CustodyAdapterFactory$': '<rootDir>/__mocks__/custodyAdapterFactory.js',
        '^.*ListingService$': '<rootDir>/__mocks__/ListingService.js',
        '^.*TradeService$': '<rootDir>/__mocks__/TradeService.js',
        '^.*PaymentService$': '<rootDir>/__mocks__/PaymentService.js',
        '^.*CreditTransferService$': '<rootDir>/__mocks__/CreditTransferService.js',
        '^.*types$': '<rootDir>/__mocks__/types.js',
        '^.*pool$': '<rootDir>/__mocks__/pool.js',
        '^.*circuitBreaker$': '<rootDir>/__mocks__/circuitBreaker.js',
        '^.*advisoryLock$': '<rootDir>/__mocks__/advisoryLock.js',
        '^.*blockchain$': '<rootDir>/__mocks__/blockchain.js',
        '^.*email$': '<rootDir>/__mocks__/email.js',
        '^.*ipfs$': '<rootDir>/__mocks__/ipfs.js',
        '^@supabase/supabase-js$': '<rootDir>/__mocks__/supabase.js',
        '^uuid$': '<rootDir>/__mocks__/uuid.js',
        '^ethers$': '<rootDir>/__mocks__/ethers.js',
        '^pg$': '<rootDir>/__mocks__/pg.js',
        '^razorpay$': '<rootDir>/__mocks__/razorpay.js',
        '^(.*)\\.js$': '$1.js'
      }
    },
    {
      displayName: 'concurrency',
      testMatch: ['<rootDir>/src/tests/concurrency/**/*.test.js'],
      setupFilesAfterEnv: ['<rootDir>/src/tests/setup.js'],
      transform: {
        '^.+\\.(ts|tsx|js|jsx)$': '<rootDir>/noTransform.js'
      },
      moduleNameMapper: {
        '^.*FeeService$': '<rootDir>/__mocks__/FeeService.js',
        '^.*SettlementEngine$': '<rootDir>/__mocks__/SettlementEngine.js',
        '^.*CustodyAdapterFactory$': '<rootDir>/__mocks__/custodyAdapterFactory.js',
        '^.*ListingService$': '<rootDir>/__mocks__/ListingService.js',
        '^.*TradeService$': '<rootDir>/__mocks__/TradeService.js',
        '^.*PaymentService$': '<rootDir>/__mocks__/PaymentService.js',
        '^.*CreditTransferService$': '<rootDir>/__mocks__/CreditTransferService.js',
        '^.*types$': '<rootDir>/__mocks__/types.js',
        '^.*pool$': '<rootDir>/__mocks__/pool.js',
        '^.*circuitBreaker$': '<rootDir>/__mocks__/circuitBreaker.js',
        '^.*advisoryLock$': '<rootDir>/__mocks__/advisoryLock.js',
        '^.*blockchain$': '<rootDir>/__mocks__/blockchain.js',
        '^.*email$': '<rootDir>/__mocks__/email.js',
        '^.*ipfs$': '<rootDir>/__mocks__/ipfs.js',
        '^@supabase/supabase-js$': '<rootDir>/__mocks__/supabase.js',
        '^uuid$': '<rootDir>/__mocks__/uuid.js',
        '^ethers$': '<rootDir>/__mocks__/ethers.js',
        '^pg$': '<rootDir>/__mocks__/pg.js',
        '^razorpay$': '<rootDir>/__mocks__/razorpay.js',
        '^(.*)\\.js$': '$1.js'
      }
    },
    {
      displayName: 'failure-injection',
      testMatch: ['<rootDir>/src/tests/failure-injection/**/*.test.js'],
      setupFilesAfterEnv: ['<rootDir>/src/tests/setup.js'],
      transform: {
        '^.+\\.(ts|tsx|js|jsx)$': '<rootDir>/noTransform.js'
      },
      moduleNameMapper: {
        '^.*FeeService$': '<rootDir>/__mocks__/FeeService.js',
        '^.*SettlementEngine$': '<rootDir>/__mocks__/SettlementEngine.js',
        '^.*CustodyAdapterFactory$': '<rootDir>/__mocks__/custodyAdapterFactory.js',
        '^.*OnChainCustodyAdapter$': '<rootDir>/__mocks__/OnChainCustodyAdapter.js',
        '^.*LedgerCustodyAdapter$': '<rootDir>/__mocks__/LedgerCustodyAdapter.js',
        '^.*ListingService$': '<rootDir>/__mocks__/ListingService.js',
        '^.*TradeService$': '<rootDir>/__mocks__/TradeService.js',
        '^.*PaymentService$': '<rootDir>/__mocks__/PaymentService.js',
        '^.*CreditTransferService$': '<rootDir>/__mocks__/CreditTransferService.js',
        '^.*EventProcessor$': '<rootDir>/__mocks__/EventProcessor.js',
        '^.*types$': '<rootDir>/__mocks__/types.js',
        '^.*pool$': '<rootDir>/__mocks__/pool.js',
        '^.*circuitBreaker$': '<rootDir>/__mocks__/circuitBreaker.js',
        '^.*advisoryLock$': '<rootDir>/__mocks__/advisoryLock.js',
        '^.*blockchain$': '<rootDir>/__mocks__/blockchain.js',
        '^.*email$': '<rootDir>/__mocks__/email.js',
        '^.*ipfs$': '<rootDir>/__mocks__/ipfs.js',
        '^@supabase/supabase-js$': '<rootDir>/__mocks__/supabase.js',
        '^uuid$': '<rootDir>/__mocks__/uuid.js',
        '^ethers$': '<rootDir>/__mocks__/ethers.js',
        '^pg$': '<rootDir>/__mocks__/pg.js',
        '^razorpay$': '<rootDir>/__mocks__/razorpay.js',
        '^(.*)\\.js$': '$1.js'
      }
    },
    {
      displayName: 'e2e',
      testMatch: ['<rootDir>/src/tests/e2e/SettlementFlow.test.js'],
      setupFilesAfterEnv: ['<rootDir>/src/tests/setup.js'],
      transform: {
        '^.+\\.(ts|tsx|js|jsx)$': '<rootDir>/noTransform.js'
      },
      moduleNameMapper: {
        '^.*FeeService$': '<rootDir>/__mocks__/FeeService.js',
        '^.*SettlementEngine$': '<rootDir>/__mocks__/SettlementEngine.js',
        '^.*CustodyAdapterFactory$': '<rootDir>/__mocks__/custodyAdapterFactory.js',
        '^.*OnChainCustodyAdapter$': '<rootDir>/__mocks__/OnChainCustodyAdapter.js',
        '^.*LedgerCustodyAdapter$': '<rootDir>/__mocks__/LedgerCustodyAdapter.js',
        '^.*ListingService$': '<rootDir>/__mocks__/ListingService.js',
        '^.*TradeService$': '<rootDir>/__mocks__/TradeService.js',
        '^.*PaymentService$': '<rootDir>/__mocks__/PaymentService.js',
        '^.*CreditTransferService$': '<rootDir>/__mocks__/CreditTransferService.js',
        '^.*EventProcessor$': '<rootDir>/__mocks__/EventProcessor.js',
        '^.*types$': '<rootDir>/__mocks__/types.js',
        '^.*pool$': '<rootDir>/__mocks__/pool.js',
        '^.*circuitBreaker$': '<rootDir>/__mocks__/circuitBreaker.js',
        '^.*advisoryLock$': '<rootDir>/__mocks__/advisoryLock.js',
        '^.*blockchain$': '<rootDir>/__mocks__/blockchain.js',
        '^.*email$': '<rootDir>/__mocks__/email.js',
        '^.*ipfs$': '<rootDir>/__mocks__/ipfs.js',
        '^@supabase/supabase-js$': '<rootDir>/__mocks__/supabase.js',
        '^uuid$': '<rootDir>/__mocks__/uuid.js',
        '^ethers$': '<rootDir>/__mocks__/ethers.js',
        '^pg$': '<rootDir>/__mocks__/pg.js',
        '^razorpay$': '<rootDir>/__mocks__/razorpay.js',
        '^(.*)\\.js$': '$1.js'
      }
    }
  ]
};