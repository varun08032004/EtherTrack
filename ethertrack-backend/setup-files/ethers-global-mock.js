// Setup file that runs BEFORE any test files are loaded
// Mocks ethers and minter globally by directly modifying the module cache

console.log('[setup-files/ethers-global-mock.js] Setting up global mocks');

// Create the ethers mock
const ethersMock = {
  Wallet: {
    createRandom: () => ({
      address: '0x' + '1'.repeat(40),
      signMessage: () => Promise.resolve('0x' + '2'.repeat(130)),
      privateKey: '0x' + '3'.repeat(64),
    }),
  },
  verifyMessage: () => '0x' + '1'.repeat(40),
  default: {
    Wallet: {
      createRandom: () => ({
        address: '0x' + '1'.repeat(40),
        signMessage: () => Promise.resolve('0x' + '2'.repeat(130)),
        privateKey: '0x' + '3'.repeat(64),
      }),
    },
    verifyMessage: () => '0x' + '1'.repeat(40),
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
  },
};

// Create the minter mock
const minterMock = {
  verifyKYCOnChain: () => Promise.resolve({ success: true, txHash: '0xmock' }),
  mintApprovedCredit: () => Promise.resolve({ success: true, txHash: '0xmock' }),
  linkWalletOnChain: () => Promise.resolve({ success: true, txHash: '0xmock' }),
  isUserKYCVerified: () => Promise.resolve(true),
  getLiveETHRate: () => Promise.resolve('2000'),
};

// Inject the mocks into the module cache so any require() gets our mocks
require.cache['ethers'] = {
  id: 'ethers',
  filename: 'ethers',
  loaded: true,
  exports: {
    ...ethersMock,
    ...ethersMock.default,
  },
};

require.cache['../services/minter'] = {
  id: '../services/minter',
  filename: '../services/minter',
  loaded: true,
  exports: minterMock,
};

require.cache['../../services/minter'] = {
  id: '../../services/minter',
  filename: '../../services/minter',
  loaded: true,
  exports: minterMock,
};

// Also inject into the default ethers path variations
require.cache['ethers/index.js'] = require.cache['ethers'];
require.cache['ethers/lib/index.js'] = require.cache['ethers'];

console.log('[setup-files/ethers-global-mock.js] Ethers and minter mocked globally via module cache');