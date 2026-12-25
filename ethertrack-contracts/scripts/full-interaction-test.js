const { ethers } = require('ethers');
const provider = new ethers.JsonRpcProvider('http://127.0.0.1:8545');
const deployerKey = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';
const wallet = new ethers.Wallet(deployerKey, provider);

// Manual nonce tracking
let manualNonce = null;

async function syncNonce() {
  const nonce = await provider.getTransactionCount(wallet.address, 'latest');
  manualNonce = nonce;
  console.log('Current nonce:', nonce);
}

function getNextNonce() {
  if (manualNonce === null) {
    throw new Error('Nonce not initialized. Call syncNonce first.');
  }
  const nonce = manualNonce;
  console.log('getNextNonce: returning', nonce, 'next will be', manualNonce + 1);
  manualNonce = manualNonce + 1;
  return nonce;
}

const KYCRegistry = require('../artifacts/contracts/KYCRegistry.sol/KYCRegistry.json');
const CarbonCreditToken = require('../artifacts/contracts/CarbonCreditToken.sol/CarbonCreditToken.json');
const Marketplace = require('../artifacts/contracts/Marketplace.sol/Marketplace.json');
const CreditLedger = require('../artifacts/contracts/CreditLedger.sol/CreditLedger.json');
const Treasury = require('../artifacts/contracts/Treasury.sol/Treasury.json');

const addresses = {
  KYCRegistry: '0x1291Be112d480055DaFd8a610b7d1e203891C274',
  Treasury: '0x5f3f1dBD7B74C6B46e8c44f98792A1dAf8d69154',
  CarbonCreditToken: '0xb7278A61aa25c888815aFC32Ad3cC52fF24fE575',
  EmissionRegistry: '0xCD8a1C3ba11CF5ECfa6267617243239504a98d90',
  Marketplace: '0xFD471836031dc5108809D173A067e8486B9047A3',
  CreditLedger: '0xc351628EB244ec633d5f21fBD6621e1a683B1181',
};

const deployer = '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266';

async function main() {
  await syncNonce();
  const kyc = new ethers.Contract(addresses.KYCRegistry, KYCRegistry.abi, wallet);
  const token = new ethers.Contract(addresses.CarbonCreditToken, CarbonCreditToken.abi, wallet);
  const marketplace = new ethers.Contract(addresses.Marketplace, Marketplace.abi, wallet);
  const creditLedger = new ethers.Contract(addresses.CreditLedger, CreditLedger.abi, wallet);
  const treasury = new ethers.Contract(addresses.Treasury, Treasury.abi, wallet);
  
  console.log('=== KYC VERIFICATION ===');
  const userIdHash = ethers.keccak256(ethers.toUtf8Bytes('deployer-kyc-ethertrack'));
  console.log('UserIdHash:', userIdHash);
  
  console.log('Sending verifyKYC...');
  const verifyTx = await kyc.verifyKYC(userIdHash, ethers.keccak256(ethers.toUtf8Bytes('kyc-data')), { nonce: getNextNonce() });
  console.log('verifyKYC sent, hash:', verifyTx.hash);
  const verifyReceipt = await verifyTx.wait();
  console.log('KYC verified, gas used:', verifyReceipt.gasUsed.toString());
  
  // Don't re-sync from provider - use manual nonce
  console.log('Sending linkWallet...');
  const linkTx = await kyc.linkWallet(userIdHash, deployer, { nonce: getNextNonce() });
  console.log('linkWallet sent, hash:', linkTx.hash);
  const linkReceipt = await linkTx.wait();
  console.log('Wallet linked, gas used:', linkReceipt.gasUsed.toString());
  
  const kycResult = await kyc.isKYCVerified(deployer);
  console.log('Deployer KYC verified (wallet):', kycResult);
  
  console.log('\n=== CARBON CREDIT TOKEN ===');
  const operator = await token.operator();
  console.log('Token operator:', operator);
  
  if (operator === '0x0000000000000000000000000000000000000000') {
    console.log('Setting operator...');
    const setOpTx = await token.setOperator(deployer, { nonce: getNextNonce() });
    await setOpTx.wait();
    console.log('Operator set');
  }
  
  console.log('Minting credit...');
  const serialNumber = 'TEST-SOLAR-' + Date.now();
  const mintTx = await token.mintCredit({
    to: deployer,
    amount: 100,
    projectName: 'Test Solar Project',
    location: 'Rajasthan, India',
    standard: 0,
    projectType: 'Solar',
    developer: 'Test Developer',
    vintageYear: 2024,
    expiryDate: Math.floor(Date.now() / 1000) + 365 * 24 * 60 * 60,
    serialNumber: serialNumber,
    metadataURI: 'ipfs://test'
  }, { nonce: getNextNonce() });
  const mintReceipt = await mintTx.wait();
  console.log('Credit minted! Gas used:', mintReceipt.gasUsed.toString());
  
  const nextTokenId = await token.getNextTokenId();
  console.log('Next token ID:', nextTokenId.toString());
  
  if (nextTokenId > 0) {
    const tokenId = 0;
    const balance = await token.balanceOf(deployer, tokenId);
    console.log('Balance of tokenId 0:', balance.toString());
    const metadata = await token.getCreditMetadata(tokenId);
    console.log('Metadata:', metadata);
  }
  
  console.log('\n=== MARKETPLACE ===');
  // Set Marketplace as approved receiver
  const setReceiverTx = await token.setApprovedReceiver(addresses.Marketplace, true, { nonce: getNextNonce() });
  await setReceiverTx.wait();
  console.log('Marketplace set as approved receiver');
  
  // Approve Marketplace to spend tokens
  const tokenId = 0;
  const amount = 50;
  const approveTx = await token.setApprovalForAll(addresses.Marketplace, true, { nonce: getNextNonce() });
  await approveTx.wait();
  console.log('Approved Marketplace for all tokens');
  
  // List credits for sale
  const pricePerUnit = ethers.parseEther('0.01'); // 0.01 ETH per credit
  const pricePerUnitINR = 1000; // ₹1000 per credit
  const duration = 7 * 24 * 60 * 60; // 7 days
  const listTx = await marketplace.listCredit(tokenId, amount, pricePerUnit, pricePerUnitINR, duration, { nonce: getNextNonce() });
  const listReceipt = await listTx.wait();
  console.log('Credits listed for sale! Gas used:', listReceipt.gasUsed.toString());
  
  // Check listing
  const listingCount = await marketplace.totalListings();
  console.log('Listing count:', listingCount.toString());
  
  console.log('\n=== CREDIT LEDGER ===');
  const ledgerOwner = await creditLedger.owner();
  console.log('CreditLedger owner:', ledgerOwner);
  
  console.log('\n=== TREASURY ===');
  const treasuryOwner = await treasury.owner();
  console.log('Treasury owner:', treasuryOwner);
  
  console.log('\n=== ALL TESTS PASSED ===');
}

main().catch(console.error);