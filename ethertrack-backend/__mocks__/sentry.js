// __mocks__/sentry.js
module.exports = {
  init: jest.fn(),
  captureException: jest.fn(),
  captureMessage: jest.fn(),
  addBreadcrumb: jest.fn(),
  setUser: jest.fn(),
  setTag: jest.fn(),
  setContext: jest.fn(),
  flush: jest.fn().mockResolvedValue(true),
  close: jest.fn().mockResolvedValue(true),
  Handlers: {
    requestHandler: () => (req, res, next) => next(),
    errorHandler: () => (err, req, res, next) => next(err),
  },
  Integrations: {
    Http: class HttpIntegration {
      constructor() {
        this.name = 'Http';
      }
      setupOnce() {}
    },
    Express: class ExpressIntegration {
      constructor() {
        this.name = 'Express';
      }
      setupOnce() {}
    },
  },
};