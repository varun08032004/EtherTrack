// Mock for ethers - Windows compatible
class JsonRpcProvider {
  constructor(url) {
    this.url = url;
  }
  getBlockNumber() {
    return Promise.resolve(12345678);
  }
  getBlock() {
    return Promise.resolve({ timestamp: Math.floor(Date.now() / 1000) });
  }
}

class Wallet {
  constructor(privateKey, provider) {
    this.privateKey = privateKey;
    this.provider = provider;
    this.address = '0x1234567890123456789012345678901234567890';
  }
  connect(provider) {
    return new Wallet(this.privateKey, provider);
  }
}

class Contract {
  constructor(address, abi, signer) {
    this.address = address;
    this.abi = abi;
    this.signer = signer;
    this.filters = {};
  }
  listCreditFor() {
    return Promise.resolve({ 
      hash: '0xmock', 
      wait: () => Promise.resolve({ status: 1, blockNumber: 12345, transactionIndex: 0 }) 
    });
  }
  settleINRTrade() {
    return Promise.resolve({ 
      hash: '0xmock', 
      wait: () => Promise.resolve({ status: 1, blockNumber: 12345, transactionIndex: 0 }) 
    });
  }
  cancelListingFor() {
    return Promise.resolve({ 
      hash: '0xmock', 
      wait: () => Promise.resolve({ status: 1, blockNumber: 12345, transactionIndex: 0 }) 
    });
  }
  buyCredit() {
    return Promise.resolve({ 
      hash: '0xmock', 
      wait: () => Promise.resolve({ status: 1, blockNumber: 12345, transactionIndex: 0 }) 
    });
  }
  on() {}
  once() {}
  off() {}
  removeAllListeners() {}
}

class WebSocketProvider {
  constructor(url) {
    this.url = url;
  }
  on() {}
  once() {}
  off() {}
}

const ethers = {
  JsonRpcProvider,
  Wallet,
  Contract,
  WebSocketProvider,
  toBigInt: (val) => BigInt(val),
  toUtf8Bytes: (val) => new TextEncoder().encode(val),
  keccak256: (val) => '0x' + '0'.repeat(64),
  formatEther: (val) => val.toString(),
  parseEther: (val) => BigInt(val),
  ZeroHash: '0x' + '0'.repeat(64),
  ZeroAddress: '0x' + '0'.repeat(40),
  formatUnits: (val, decimals) => (Number(val) / Math.pow(10, decimals)).toString(),
  parseUnits: (val, decimals) => BigInt(Math.floor(Number(val) * Math.pow(10, decimals))),
  Interface: class {
    parseLog() { return {}; }
    encodeFunctionData() { return '0x'; }
    getEvent() { return {}; }
    getFunction() { return {}; }
  },
  EventFragment: class EventFragment {},
  FunctionFragment: class FunctionFragment {},
  Error: class EthersError extends Error {},
  ethers: {
    JsonRpcProvider,
    Wallet,
    Contract,
    WebSocketProvider,
  }
};

module.exports = { default: ethers, ...ethers };