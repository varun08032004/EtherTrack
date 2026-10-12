export default {
  testEnvironment: 'node',
  roots: ['<rootDir>/api'],
  testMatch: ['**/*.test.js'],
  moduleFileExtensions: ['ts', 'js', 'json'],
  transform: {
    '^.+\\.ts$': ['ts-jest', {
      useESM: true,
      isolatedModules: true,
      tsconfig: 'tsconfig.test.json'
    }]
  },
  transformIgnorePatterns: [
    '/node_modules/(?!(@faker-js/faker|supertest|pg|uuid|@supabase/supabase-js|ethers).*)'
  ],
moduleNameMapper: {
    '^@faker-js/faker$': '<rootDir>/node_modules/@faker-js/faker',
    '^supertest$': '<rootDir>/node_modules/supertest',
    '^pg$': '<rootDir>/node_modules/pg',
    '^uuid$': '<rootDir>/node_modules/uuid',
    '^jsonwebtoken$': '<rootDir>/node_modules/jsonwebtoken',
    '.*/services/redis\\.js$': '<rootDir>/../ethertrack-backend/src/services/__mocks__/redis.js',
  },
  setupFiles: ['<rootDir>/jest.setup.js'],
setupFilesAfterEnv: [],
  testTimeout: 60000,
  verbose: true,
  collectCoverageFrom: [
    'ethertrack-backend/src/**/*.ts',
    '!ethertrack-backend/src/**/*.d.ts',
  ],
  coverageDirectory: 'test-results/coverage/api',
  coverageReporters: ['text', 'lcov', 'html'],
  reporters: [
    'default',
    ['jest-junit', { outputDirectory: 'test-results', outputName: 'api-junit.xml' }],
  ],
  globals: {
    'ts-jest': {
      tsconfig: 'tsconfig.test.json',
      useESM: true
    }
  }
};