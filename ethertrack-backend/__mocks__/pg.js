// Mock for pg
const mockPool = {
  safeQuery: jest.fn().mockResolvedValue({ rows: [] }),
  withTransaction: jest.fn(async (fn) => {
    const mockClient = {
      query: jest.fn().mockResolvedValue({ rows: [] }),
      release: jest.fn()
    };
    return fn(mockClient);
  }),
  query: jest.fn().mockResolvedValue({ rows: [] }),
  connect: jest.fn().mockResolvedValue({
    query: jest.fn().mockResolvedValue({ rows: [] }),
    release: jest.fn()
  }),
  end: jest.fn().mockResolvedValue(undefined),
  on: jest.fn(),
  totalCount: 10,
  idleCount: 5,
  waitingCount: 0
};

module.exports = {
  Pool: jest.fn().mockImplementation(() => mockPool),
  Client: jest.fn().mockImplementation(() => ({
    query: jest.fn().mockResolvedValue({ rows: [] }),
    release: jest.fn()
  })),
  types: {
    setTypeParser: jest.fn(),
    getTypeParser: jest.fn()
  },
  defaults: {},
  default: { Pool: jest.fn().mockImplementation(() => mockPool) }
};