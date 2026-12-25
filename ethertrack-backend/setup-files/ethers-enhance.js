// Setup file that runs BEFORE test files are loaded
// Enhances the ethers mock with jest.fn for both test file and wallet.js

console.log('[setup-files/ethers-enhance.js] Enhancing ethers mock');

const ethers = require('ethers');

// The module export is { default: ethers, ...ethers }
const ethersObj = ethers.ethers || ethers.default || ethers;

if (ethersObj && !ethersObj.Wallet?.createRandom?.mockImplementation) {
  ethersObj.Wallet = {
    createRandom: jest.fn().mockImplementation(() => ({
      address: '0x' + '1'.repeat(40),
      signMessage: jest.fn().mockResolvedValue('0x' + '2'.repeat(130)),
      privateKey: '0x' + '3'.repeat(64),
    })),
  };
  ethersObj.verifyMessage = jest.fn((message, signature) => '0x' + '1'.repeat(40));
  
  // Also update the module export properties
  ethers.Wallet = ethersObj.Wallet;
  ethers.verifyMessage = ethersObj.verifyMessage;
}

console.log('[setup-files/ethers-enhance.js] Ethers mock enhanced');