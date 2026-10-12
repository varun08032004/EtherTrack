// Mock Redis client for testing
const mockRedisClient = {
  duplicate: () => mockRedisClient,
  subscribe: (channel, callback) => callback && callback(null),
  on: (event, handler) => {},
  del: async (...keys) => keys.length,
  scan: async (cursor, match, pattern, count) => ['0', []],
  expire: async (key, seconds) => 1,
  info: async (section) => '',
  ping: async () => 'PONG',
  publish: async (channel, message) => 1,
  pipeline: () => ({
    del: (key) => {},
    expire: (key, seconds) => {},
    exec: async () => []
  }),
  quit: async () => 'OK',
  on: (event, handler) => {}
};

module.exports = {
  getRedis: () => mockRedisClient
};