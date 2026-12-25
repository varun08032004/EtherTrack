const hre  = require("hardhat");
const fs   = require("fs");
const path = require("path");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  const network    = hre.network.name;
  const chainId    = (await hre.ethers.provider.getNetwork()).chainId;
  const balance    = await hre.ethers.provider.getBalance(deployer.address);

  console.log("🚀 EtherTrack Core Deployment (Anvil)");
  console.log("══════════════════════════════════════════════════════");
  console.log(`Network:  ${network} (chainId: ${chainId})`);
  console.log(`Deployer: ${deployer.address}`);
  console.log(`Balance:  ${hre.ethers.formatEther(balance)} ETH`);
  console.log("");

  const addresses = {};

  console.log("1️⃣  Deploying KYCRegistry...");
  const KYCRegistry = await hre.ethers.getContractFactory("KYCRegistry");
  const kyc = await KYCRegistry.deploy(deployer.address);
  await kyc.waitForDeployment();
  addresses.KYCRegistry = await kyc.getAddress();
  console.log(`   ✅ KYCRegistry: ${addresses.KYCRegistry}`);

  console.log("2️⃣  Deploying Treasury...");
  const Treasury = await hre.ethers.getContractFactory("Treasury");
  const treasury = await Treasury.deploy(deployer.address);
  await treasury.waitForDeployment();
  addresses.Treasury = await treasury.getAddress();
  console.log(`   ✅ Treasury: ${addresses.Treasury}`);

  console.log("3️⃣  Deploying CarbonCreditToken...");
  const CarbonCreditToken = await hre.ethers.getContractFactory("CarbonCreditToken");
  const token = await CarbonCreditToken.deploy(deployer.address, addresses.KYCRegistry);
  await token.waitForDeployment();
  addresses.CarbonCreditToken = await token.getAddress();
  console.log(`   ✅ CarbonCreditToken: ${addresses.CarbonCreditToken}`);

  console.log("4️⃣  Deploying EmissionRegistry...");
  const EmissionRegistry = await hre.ethers.getContractFactory("EmissionRegistry");
  const emission = await EmissionRegistry.deploy(deployer.address, addresses.KYCRegistry);
  await emission.waitForDeployment();
  addresses.EmissionRegistry = await emission.getAddress();
  console.log(`   ✅ EmissionRegistry: ${addresses.EmissionRegistry}`);

  console.log("5️⃣  Deploying CCTSRegistry...");
  const CCTSRegistry = await hre.ethers.getContractFactory("CCTSRegistry");
  const cctsRegistry = await CCTSRegistry.deploy(deployer.address);
  await cctsRegistry.waitForDeployment();
  addresses.CCTSRegistry = await cctsRegistry.getAddress();
  console.log(`   ✅ CCTSRegistry: ${addresses.CCTSRegistry}`);

  console.log("6️⃣  Deploying CCTSOffsetToken...");
  const CCTSOffsetToken = await hre.ethers.getContractFactory("CCTSOffsetToken");
  const offsetToken = await CCTSOffsetToken.deploy(deployer.address);
  await offsetToken.waitForDeployment();
  addresses.CCTSOffsetToken = await offsetToken.getAddress();
  console.log(`   ✅ CCTSOffsetToken: ${addresses.CCTSOffsetToken}`);

  console.log("7️⃣  Deploying AuditTrail...");
  const AuditTrail = await hre.ethers.getContractFactory("AuditTrail");
  const auditTrail = await AuditTrail.deploy(deployer.address);
  await auditTrail.waitForDeployment();
  addresses.AuditTrail = await auditTrail.getAddress();
  console.log(`   ✅ AuditTrail: ${addresses.AuditTrail}`);

  // ── Save deployment files
  const timestamp      = Date.now();
  const deploymentsDir = path.join(__dirname, "../deployments");
  if (!fs.existsSync(deploymentsDir)) fs.mkdirSync(deploymentsDir);

  const deploymentData = {
    network, chainId: chainId.toString(), deployer: deployer.address,
    timestamp: new Date().toISOString(), contracts: addresses,
  };
  fs.writeFileSync(
    path.join(deploymentsDir, `${network}_core_${timestamp}.json`),
    JSON.stringify(deploymentData, null, 2)
  );

  const envContent = `
# ─── CORE CONTRACTS .env ────────────────────────────────────────────────────────────
KYC_REGISTRY_ADDRESS=${addresses.KYCRegistry}
TREASURY_ADDRESS=${addresses.Treasury}
CARBON_CREDIT_TOKEN_ADDRESS=${addresses.CarbonCreditToken}
EMISSION_REGISTRY_ADDRESS=${addresses.EmissionRegistry}
CCTS_REGISTRY_ADDRESS=${addresses.CCTSRegistry}
CCTS_OFFSET_TOKEN_ADDRESS=${addresses.CCTSOffsetToken}
AUDIT_CONTRACT_ADDRESS=${addresses.AuditTrail}
`.trim();
  fs.writeFileSync(path.join(deploymentsDir, `${network}_core.env`), envContent);
  console.log(`\n📁 Saved: deployments/${network}_core_${timestamp}.json and deployments/${network}_core.env`);

  // ── Post-deployment wiring
  console.log("");
  console.log("⚙️  Post-deployment configuration...");

  await (await kyc.addKYCOperator(deployer.address)).wait();
  console.log("   ✅ Deployer added as KYC operator");

  console.log("");
  console.log("══════════════════════════════════════════════════════");
  console.log("🎉 CORE DEPLOYMENT COMPLETE!");
  console.log("══════════════════════════════════════════════════════");
  Object.entries(addresses).forEach(([name, addr]) => {
    console.log(`  ${name.padEnd(22)} ${addr}`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});