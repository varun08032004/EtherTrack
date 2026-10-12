// Mock for EventProcessor

class EventProcessor {
  constructor() {
    this.processEvent = jest.fn().mockResolvedValue(undefined);
    this.processBlockRange = jest.fn().mockResolvedValue({ processed: 0, failed: 0 });
    this.processor = {
      on: jest.fn(),
      once: jest.fn(),
      off: jest.fn()
    };
  }

  async processEvent(event) {
    return this.processEvent(event);
  }

  async processBlockRange(fromBlock, toBlock) {
    return this.processBlockRange(fromBlock, toBlock);
  }
}

module.exports = { EventProcessor };