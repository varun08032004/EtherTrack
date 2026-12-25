const hre  = require("hardhat");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  const CreditLedger = await hre.ethers.getContractFactory("CreditLedger");
  const cl = await CreditLedger.deploy(deployer.address);
  await cl.waitForDeployment();
  console.log("CreditLedger:", await cl.getAddress());
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});