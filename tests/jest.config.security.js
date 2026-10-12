export default {
  testEnvironment: 'node',
  roots: ['<rootDir>/security'],
  testMatch: ['**/*.test.ts'],
  moduleFileExtensions: ['ts', 'js', 'json'],
  transform: {
    '^.+\\.ts$': ['ts-jest', {
      useESM: true,
      tsconfig: 'tsconfig.test.json',
    }],
  },
  moduleNameMapper: {
    '^(\\.{1,2}/.*)\\.js$': '$1',
  },
  setupFilesAfterEnv: ['<rootDir>/utils/test-setup.ts'],
  testTimeout: 120000,
  verbose: true,
  collectCoverageFrom: [
    'ethertrack-backend/src/**/*.ts',
    '!ethertrack-backend/src/**/*.d.ts',
  ],
  coverageDirectory: 'test-results/coverage/security',
  coverageReporters: ['text', 'lcov', 'html'],
  reporters: [
    'default',
    ['jest-junit', { outputDirectory: 'test-results', outputName: 'security-junit.xml' }],
  ],
};