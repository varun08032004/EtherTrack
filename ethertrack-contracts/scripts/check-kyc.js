const { ethers } = require('ethers');
const provider = new ethers.JsonRpcProvider('http://127.0.0.1:8545');
const KYCRegistry = require('../artifacts/contracts/KYCRegistry.sol/KYCRegistry.json');
const deployerKey = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
const wallet = new ethers.Wallet(deployerKey, provider);
const kyc = new ethers.Contract('0xa85233C63b9Ee964Add6F2cffe00Fd84eb32338f', KYCRegistry.abi, wallet);
const deployer = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';

async function main() {
  const result = await kyc.isKYCVerified(deployer);
  console.log('Deployer KYC verified (wallet):', result);
  const userIdHash = ethers.keccak256(ethers.toUtf8Bytes('deployer-kyc-ethertrack'));
  const record = await kyc.getKYCRecordByWallet(deployer);
  console.log('KYC record:', record);
}

main().catch(console.error);