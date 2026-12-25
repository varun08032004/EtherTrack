// Setup file that runs BEFORE any test files are loaded
// Mocks ethers and minter using jest.mock (hoisted)

console.log('[setup-files/ethers-mock.js] Mocking ethers and minter');

jest.mock('ethers', () => {
  const mockEthers = {
    Wallet: { createRandom: () => ({ address: '0x' + '1'.repeat(40), signMessage: () => Promise.resolve('0x' + '2'.repeat(130)), privateKey: '0x' + '3'.repeat(64) }) },
    verifyMessage: () => '0x' + '1'.repeat(40),
    keccak256: (val) => '0x' + '0'.repeat(64),
    toUtf8Bytes: (val) => new TextEncoder().encode(val),
    toBigInt: (val) => BigInt(val),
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
    JsonRpcProvider: () => ({ getBlockNumber: () => Promise.resolve(12345678), getBlock: () => Promise.resolve({ timestamp: Math.floor(Date.now() / 1000) }) }),
    Contract: () => ({ listCreditFor: () => Promise.resolve({ hash: '0xmock', wait: () => Promise.resolve({ status: 1 }) }), settleINRTrade: () => Promise.resolve({ hash: '0xmock', wait: () => Promise.resolve({ status: 1 }) }), cancelListingFor: () => Promise.resolve({ hash: '0xmock', wait: () => Promise.resolve({ status: 1 }) }), buyCredit: () => Promise.resolve({ hash: '0xmock', wait: () => Promise.resolve({ status: 1 }) }), on: () => {} }),
    WebSocketProvider: () => ({ on: () => {} }),
  };
  return {
    ...mockEthers,
    ethers: mockEthers,
    default: mockEthers,
  };
});

jest.mock('../services/minter', () => ({
  verifyKYCOnChain: () => Promise.resolve({ success: true, txHash: '0xmock' }),
  mintApprovedCredit: () => Promise.resolve({ success: true, txHash: '0xmock' }),
  linkWalletOnChain: () => Promise.resolve({ success: true, txHash: '0xmock' }),
  isUserKYCVerified: () => Promise.resolve(true),
  getLiveETHRate: () => Promise.resolve('2000'),
}));

console.log('[setup-files/ethers-mock.js] Ethers and minter mocked');