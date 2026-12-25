export default {
  testEnvironment: 'node',
  testMatch: ['**/e2e/**/*.test.js'],
  testTimeout: 120000,
  setupFiles: ['<rootDir>/jest.setup.e2e.js'],
  collectCoverageFrom: [
    'routes/**/*.js',
    'src/services/**/*.js',
    '!**/node_modules/**',
  ],
  coverageDirectory: 'coverage/e2e',
  verbose: true,
  forceExit: true,
  detectOpenHandles: true,
  maxWorkers: 1,
};