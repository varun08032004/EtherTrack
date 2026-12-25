const hre  = require("hardhat");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  const network    = hre.network.name;
  const chainId    = (await hre.ethers.provider.getNetwork()).chainId;
  const balance    = await hre.ethers.provider.getBalance(deployer.address);

  console.log("🚀 EtherTrack Full Deployment (Anvil)");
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

  console.log("8️⃣  Deploying CreditLedger...");
  const CreditLedger = await hre.ethers.getContractFactory("CreditLedger");
  const creditLedger = await CreditLedger.deploy(deployer.address);
  await creditLedger.waitForDeployment();
  addresses.CreditLedger = await creditLedger.getAddress();
  console.log(`   ✅ CreditLedger: ${addresses.CreditLedger}`);

  console.log("9️⃣  Deploying Marketplace...");
  const Marketplace = await hre.ethers.getContractFactory("Marketplace");
  const marketplace = await Marketplace.deploy(
    deployer.address,
    addresses.CarbonCreditToken,
    addresses.KYCRegistry,
    addresses.Treasury,
    deployer.address
  );
  await marketplace.waitForDeployment();
  addresses.Marketplace = await marketplace.getAddress();
  console.log(`   ✅ Marketplace: ${addresses.Marketplace} (signerWallet: ${deployer.address})`);

  // ── Save deployment files
  const fs = require('fs');
  const path = require('path');
  const timestamp      = Date.now();
  const deploymentsDir = path.join(__dirname, "../deployments");
  if (!fs.existsSync(deploymentsDir)) fs.mkdirSync(deploymentsDir);

  const deploymentData = {
    network, chainId: chainId.toString(), deployer: deployer.address,
    operatorWallet: deployer.address, timestamp: new Date().toISOString(), contracts: addresses,
  };
  fs.writeFileSync(
    path.join(deploymentsDir, `${network}_full_${timestamp}.json`),
    JSON.stringify(deploymentData, null, 2)
  );

  const envContent = `
# ─── FULL DEPLOYMENT .env ────────────────────────────────────────────────────────────
KYC_REGISTRY_ADDRESS=${addresses.KYCRegistry}
TREASURY_ADDRESS=${addresses.Treasury}
CARBON_CREDIT_TOKEN_ADDRESS=${addresses.CarbonCreditToken}
EMISSION_REGISTRY_ADDRESS=${addresses.EmissionRegistry}
CCTS_REGISTRY_ADDRESS=${addresses.CCTSRegistry}
CCTS_OFFSET_TOKEN_ADDRESS=${addresses.CCTSOffsetToken}
AUDIT_CONTRACT_ADDRESS=${addresses.AuditTrail}
CREDIT_LEDGER_ADDRESS=${addresses.CreditLedger}
MARKETPLACE_ADDRESS=${addresses.Marketplace}
`.trim();
  fs.writeFileSync(path.join(deploymentsDir, `${network}_full.env`), envContent);
  console.log(`\n📁 Saved: deployments/${network}_full_${timestamp}.json and deployments/${network}_full.env`);

  // ── Post-deployment wiring
  console.log("");
  console.log("⚙️  Post-deployment configuration...");

  await (await kyc.addKYCOperator(deployer.address)).wait();
  console.log("   ✅ Deployer added as KYC operator");

  await (await treasury.authorizeDepositor(addresses.Marketplace)).wait();
  console.log("   ✅ Marketplace authorized as Treasury depositor");

  await (await kyc.verifyKYC(
    hre.ethers.keccak256(hre.ethers.toUtf8Bytes("deployer-kyc-ethertrack")),
    hre.ethers.keccak256(hre.ethers.toUtf8Bytes("deployer-kyc-ethertrack"))
  )).wait();
  await (await kyc.linkWallet(
    hre.ethers.keccak256(hre.ethers.toUtf8Bytes("deployer-kyc-ethertrack")),
    deployer.address
  )).wait();
  console.log("   ✅ Deployer KYC verified + wallet linked");

  await (await marketplace.setAMMPool(addresses.AMMPool || addresses.CreditLedger)).wait().catch(() => {});
  console.log("   ✅ CreditLedger linked as AMMPool fallback");

  await (await marketplace.setAMMThreshold(100)).wait();
  console.log("   ✅ AMM threshold set: ≤100 credits → AMM, >100 → Order Book");

  await (await token.setOperator(deployer.address)).wait();
  console.log(`   ✅ CarbonCreditToken operator set: ${deployer.address}`);

  await (await creditLedger.setOperator(deployer.address)).wait();
  console.log(`   ✅ CreditLedger operator set: ${deployer.address}`);

  console.log("   ✅ AuditTrail ready — deployer is relayer (owner)");

  console.log("");
  console.log("═══════════════════════════════════════════════════════");
  console.log("🎉 FULL DEPLOYMENT COMPLETE!");
  console.log("═══════════════════════════════════════════════════════");
  Object.entries(addresses).forEach(([name, addr]) => {
    console.log(`  ${name.padEnd(22)} ${addr}`);
  });

  // Save addresses to file for test script
  const testAddresses = {
    ...addresses,
    deployer: deployer.address,
    network,
    chainId
  };
  fs.writeFileSync(
    path.join(__dirname, "../test-addresses.json"),
    JSON.stringify(testAddresses, null, 2)
  );
  console.log("\n📁 Saved test-addresses.json for integration tests");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});