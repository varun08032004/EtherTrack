module.exports = {
  testEnvironment: 'jsdom',
  roots: ['<rootDir>/src/components'],
  testMatch: ['**/*.test.{js,jsx}'],
  moduleFileExtensions: ['js', 'jsx', 'json'],
  setupFilesAfterEnv: ['<rootDir>/src/components/test-setup.js'],
  transform: {
    '^.+\\.(js|jsx)$': 'babel-jest',
  },
  transformIgnorePatterns: [
    '/node_modules/(?!(@testing-library|@babel)/)'
  ],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '\\.(css|less|scss|sass)$': 'identity-obj-proxy',
    '^react-router/dom$': '<rootDir>/node_modules/react-router/dist/development/dom-export.js',
  },
  collectCoverageFrom: [
    'src/components/**/*.{js,jsx}',
    '!src/components/**/*.test.{js,jsx}',
  ],
};