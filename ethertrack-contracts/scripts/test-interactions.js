const { ethers } = require('ethers');

async function main() {
  const provider = new ethers.JsonRpcProvider('http://127.0.0.1:8545');
  const deployerKey = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
  const wallet = new ethers.Wallet(deployerKey, provider);
  
const KYCRegistry = require('../artifacts/contracts/KYCRegistry.sol/KYCRegistry.json');
const CarbonCreditToken = require('../artifacts/contracts/CarbonCreditToken.sol/CarbonCreditToken.json');
  
  const kyc = new ethers.Contract('0xa85233C63b9Ee964Add6F2cffe00Fd84eb32338f', KYCRegistry.abi, wallet);
  const token = new ethers.Contract('0x7a2088a1bFc9d81c55368AE168C2C02570cB814F', CarbonCreditToken.abi, wallet);
  
  const deployer = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';
  
  // Link wallet to KYC
  const userIdHash = ethers.keccak256(ethers.toUtf8Bytes('deployer-kyc-ethertrack'));
  console.log('UserIdHash:', userIdHash);
  
  // Verify KYC
  console.log('Verifying KYC...');
  const verifyTx = await kyc.verifyKYC(userIdHash, ethers.keccak256(ethers.toUtf8Bytes('kyc-data')));
  await verifyTx.wait();
  console.log('KYC verified');
  
  // Link wallet
  console.log('Linking wallet...');
  const linkTx = await kyc.linkWallet(userIdHash, deployer);
  await linkTx.wait();
  console.log('Wallet linked');
  
  // Check KYC verified
  const result = await kyc.isKYCVerified(deployer);
  console.log('Deployer KYC verified (wallet):', result);
  
  // Test CarbonCreditToken mint
  const operator = await token.operator();
  console.log('Token operator:', operator);
  
  // Check if operator is set
  if (operator === '0x0000000000000000000000000000000000000000') {
    console.log('Setting operator...');
    const setOpTx = await token.setOperator(deployer);
    await setOpTx.wait();
    console.log('Operator set');
  }
  
  // Try minting a credit
  console.log('Minting credit...');
  const mintTx = await token.mintCredit({
    to: deployer,
    amount: 100,
    projectName: 'Test Solar Project',
    location: 'Rajasthan, India',
    standard: 0, // VCS
    projectType: 'Solar',
    developer: 'Test Developer',
    vintageYear: 2024,
    expiryDate: Math.floor(Date.now() / 1000) + 365 * 24 * 60 * 60,
    serialNumber: 'TEST-SOLAR-001',
    metadataURI: 'ipfs://test'
  });
  await mintTx.wait();
  console.log('Credit minted!');
  
  // Check balance
  const nextTokenId = await token.getNextTokenId();
  console.log('Next token ID:', nextTokenId.toString());
  
  if (nextTokenId > 0) {
    const balance = await token.balanceOf(deployer, 0);
    console.log('Balance of tokenId 0:', balance.toString());
  }
}

main().catch(console.error);