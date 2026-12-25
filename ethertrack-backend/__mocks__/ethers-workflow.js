// Minimal ethers mock for workflow tests - plain functions (no jest.fn)
console.log('[__mocks__/ethers-workflow.js] Loading ethers mock');

function createMockWallet() {
  return {
    address: '0x' + '1'.repeat(40),
    signMessage: () => Promise.resolve('0x' + '2'.repeat(130)),
    privateKey: '0x' + '3'.repeat(64),
  };
}

function mockVerifyMessage(message, signature) {
  console.log('[ethers-workflow] verifyMessage called with message:', message.substring(0, 50), 'signature:', signature.substring(0, 50));
  return '0x' + '1'.repeat(40);
}

const ethersMock = {
  Wallet: {
    createRandom: createMockWallet,
  },
  verifyMessage: mockVerifyMessage,
  JsonRpcProvider: () => ({
    getBlockNumber: () => Promise.resolve(12345678),
    getBlock: () => Promise.resolve({ timestamp: Math.floor(Date.now() / 1000) })
  }),
  Contract: () => ({
    listCreditFor: () => Promise.resolve({ hash: '0xmock', wait: () => Promise.resolve({ status: 1 }) }),
    settleINRTrade: () => Promise.resolve({ hash: '0xmock', wait: () => Promise.resolve({ status: 1 }) }),
    cancelListingFor: () => Promise.resolve({ hash: '0xmock', wait: () => Promise.resolve({ status: 1 }) }),
    buyCredit: () => Promise.resolve({ hash: '0xmock', wait: () => Promise.resolve({ status: 1 }) }),
    on: () => {}
  }),
  WebSocketProvider: () => ({ on: () => {} }),
  toBigInt: (val) => BigInt(val),
  toUtf8Bytes: (val) => new TextEncoder().encode(val),
  keccak256: (val) => '0x' + '0'.repeat(64),
  formatEther: (val) => val.toString(),
  parseEther: (val) => BigInt(val),
  ZeroHash: '0x' + '0'.repeat(64),
  ZeroAddress: '0x' + '0'.repeat(40),
  formatUnits: (val, decimals) => (Number(val) / Math.pow(10, decimals)).toString(),
  parseUnits: (val, decimals) => BigInt(Math.floor(Number(val) * Math.pow(10, decimals))),
  Interface: () => ({ parseLog: () => {} }),
  EventFragment: class EventFragment {},
  FunctionFragment: class FunctionFragment {},
  Error: class EthersError extends Error {},
};

module.exports = {
  default: ethersMock,
  ...ethersMock,
};