// Mock for puppeteer-core
module.exports = {
  launch: jest.fn().mockResolvedValue({
    newPage: jest.fn().mockResolvedValue({
      goto: jest.fn().mockResolvedValue({}),
      pdf: jest.fn().mockResolvedValue(Buffer.from('mock pdf')),
      close: jest.fn().mockResolvedValue({}),
    }),
    close: jest.fn().mockResolvedValue({}),
  }),
  connect: jest.fn().mockResolvedValue({
    newPage: jest.fn().mockResolvedValue({
      goto: jest.fn().mockResolvedValue({}),
      pdf: jest.fn().mockResolvedValue(Buffer.from('mock pdf')),
      close: jest.fn().mockResolvedValue({}),
    }),
    close: jest.fn().mockResolvedValue({}),
  }),
};