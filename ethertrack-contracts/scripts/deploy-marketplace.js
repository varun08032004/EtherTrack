const hre  = require("hardhat");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  const addresses = {
    KYCRegistry: '0x07882Ae1ecB7429a84f1D53048d35c4bB2056877',
    Treasury: '0x22753E4264FDDc6181dc7cce468904A80a363E44',
    CarbonCreditToken: '0xA7c59f010700930003b33aB25a7a0679C860f29c',
  };
  
  console.log("Deploying Marketplace...");
  const Marketplace = await hre.ethers.getContractFactory("Marketplace");
  const marketplace = await Marketplace.deploy(
    deployer.address,
    addresses.CarbonCreditToken,
    addresses.KYCRegistry,
    addresses.Treasury,
    deployer.address
  );
  await marketplace.waitForDeployment();
  const addr = await marketplace.getAddress();
  console.log(`Marketplace deployed: ${addr}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});