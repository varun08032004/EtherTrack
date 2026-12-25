// Mock for ethers - handles wallet creation and signature verification
// Uses jest.fn() which works when loaded via moduleNameMapper (Jest is initialized)
console.log('[__mocks__/ethers.js] Loading ethers mock with jest.fn');

const ethers = {
  JsonRpcProvider: jest.fn().mockImplementation(() => ({
    getBlockNumber: jest.fn().mockResolvedValue(12345678),
    getBlock: jest.fn().mockResolvedValue({ timestamp: Math.floor(Date.now() / 1000) })
  })),
  Contract: jest.fn().mockImplementation(() => ({
    listCreditFor: jest.fn().mockResolvedValue({ hash: '0xmock', wait: jest.fn().mockResolvedValue({ status: 1 }) }),
    settleINRTrade: jest.fn().mockResolvedValue({ hash: '0xmock', wait: jest.fn().mockResolvedValue({ status: 1 }) }),
    cancelListingFor: jest.fn().mockResolvedValue({ hash: '0xmock', wait: jest.fn().mockResolvedValue({ status: 1 }) }),
    buyCredit: jest.fn().mockResolvedValue({ hash: '0xmock', wait: jest.fn().mockResolvedValue({ status: 1 }) }),
    on: jest.fn()
  })),
  WebSocketProvider: jest.fn().mockImplementation(() => ({
    on: jest.fn()
  })),
  toBigInt: jest.fn((val) => BigInt(val)),
  toUtf8Bytes: jest.fn((val) => new TextEncoder().encode(val)),
  keccak256: jest.fn((val) => '0x' + '0'.repeat(64)),
  formatEther: jest.fn((val) => val.toString()),
  parseEther: jest.fn((val) => BigInt(val)),
  ZeroHash: '0x' + '0'.repeat(64),
  ZeroAddress: '0x' + '0'.repeat(40),
  formatUnits: jest.fn((val, decimals) => (Number(val) / Math.pow(10, decimals)).toString()),
  parseUnits: jest.fn((val, decimals) => BigInt(Math.floor(Number(val) * Math.pow(10, decimals)))),
  Interface: jest.fn().mockImplementation(() => ({
    parseLog: jest.fn()
  })),
  EventFragment: class EventFragment {},
  FunctionFragment: class FunctionFragment {},
  Error: class EthersError extends Error {},
  Wallet: {
    createRandom: jest.fn().mockImplementation(() => ({
      address: '0x' + '1'.repeat(40),
      signMessage: jest.fn().mockResolvedValue('0x' + '2'.repeat(130)),
      privateKey: '0x' + '3'.repeat(64),
    })),
  },
  verifyMessage: jest.fn((message, signature) => '0x' + '1'.repeat(40)),
};

module.exports = { default: ethers, ...ethers };