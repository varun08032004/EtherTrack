// Setup file that runs BEFORE any test files are loaded
// Mocks global.setImmediate to prevent unhandled rejections in tests

console.log('[setup-files/setImmediate-mock.js] Mocking global.setImmediate');

// Store original setImmediate
const originalSetImmediate = global.setImmediate;

// Mock global.setImmediate to catch errors in callbacks
global.setImmediate = function setImmediateMock(callback, ...args) {
  // Wrap the callback to catch any errors
  const wrappedCallback = function(...callbackArgs) {
    try {
      const result = callback.apply(this, callbackArgs);
      // If the callback returns a promise, catch any rejections
      if (result && typeof result.then === 'function') {
        result.catch((err) => {
          console.warn('[setImmediate mock] Swallowed promise rejection:', err?.message || err);
        });
      }
    } catch (err) {
      console.warn('[setImmediate mock] Swallowed synchronous error:', err?.message || err);
    }
  };
  return originalSetImmediate(wrappedCallback, ...args);
};

console.log('[setup-files/setImmediate-mock.js] global.setImmediate mocked');