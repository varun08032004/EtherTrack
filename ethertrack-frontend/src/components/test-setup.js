require('@testing-library/jest-dom');

// Polyfill TextEncoder for jsdom
if (typeof global.TextEncoder === 'undefined') {
  const { TextEncoder } = require('util');
  global.TextEncoder = TextEncoder;
}

// Polyfill fetch, Response, Request, Headers for jsdom
if (typeof global.fetch === 'undefined') {
  const { fetch, Response, Request, Headers } = require('node-fetch');
  global.fetch = fetch;
  global.Response = Response;
  global.Request = Request;
  global.Headers = Headers;
}