const hre  = require("hardhat");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  const network    = hre.network.name;
  const chainId    = (await hre.ethers.provider.getNetwork()).chainId;
  const balance    = await hre.ethers.provider.getBalance(deployer.address);

  console.log("🚀 Testing CarbonCreditToken Deployment");
  console.log("══════════════════════════════════════════════════════");
  console.log(`Network:  ${network} (chainId: ${chainId})`);
  console.log(`Deployer: ${deployer.address}`);
  console.log(`Balance:  ${hre.ethers.formatEther(balance)} ETH`);
  console.log("");

  // First deploy KYCRegistry
  console.log("1️⃣  Deploying KYCRegistry...");
  const KYCRegistry = await hre.ethers.getContractFactory("KYCRegistry");
  const kyc = await KYCRegistry.deploy(deployer.address);
  await kyc.waitForDeployment();
  const kycAddress = await kyc.getAddress();
  console.log(`   ✅ KYCRegistry: ${kycAddress}`);

  // Then deploy CarbonCreditToken
  console.log("2️⃣  Deploying CarbonCreditToken...");
  const CarbonCreditToken = await hre.ethers.getContractFactory("CarbonCreditToken");
  const token = await CarbonCreditToken.deploy(deployer.address, kycAddress);
  await token.waitForDeployment();
  const tokenAddress = await token.getAddress();
  console.log(`   ✅ CarbonCreditToken: ${tokenAddress}`);

  console.log("");
  console.log("🎉 TEST DEPLOYMENT COMPLETE!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});