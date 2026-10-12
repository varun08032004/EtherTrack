export default {
  testEnvironment: 'node',
  roots: ['<rootDir>/prod-readiness'],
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
  testTimeout: 180000,
  verbose: true,
  collectCoverageFrom: [
    'ethertrack-backend/src/**/*.ts',
    '!ethertrack-backend/src/**/*.d.ts',
  ],
  coverageDirectory: 'test-results/coverage/prod-readiness',
  coverageReporters: ['text', 'lcov', 'html'],
  reporters: [
    'default',
    ['jest-junit', { outputDirectory: 'test-results', outputName: 'prod-readiness-junit.xml' }],
  ],
};