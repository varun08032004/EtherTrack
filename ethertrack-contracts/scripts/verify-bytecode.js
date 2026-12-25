const hre  = require("hardhat");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  const provider = hre.ethers.provider;
  const addresses = {
    KYCRegistry: '0xa85233C63b9Ee964Add6F2cffe00Fd84eb32338f',
    Treasury: '0x4A679253410272dd5232B3Ff7cF5dbB88f295319',
    CarbonCreditToken: '0x7a2088a1bFc9d81c55368AE168C2C02570cB814F',
    EmissionRegistry: '0x09635F643e140090A9A8Dcd712eD6285858ceBef',
    CCTSRegistry: '0xc5a5C42992dECbae36851359345FE25997F5C42d',
    CCTSOffsetToken: '0x67d269191c92Caf3cD7723F116c85e6E9bf55933',
    AuditTrail: '0xE6E340D132b5f46d1e472DebcD681B2aBc16e57E',
    Marketplace: '0x851356ae760d987E095750cCeb3bC6014560891C',
    CreditLedger: '0xf5059a5D33d5853360D16C683c16e67980206f36'
  };
  for (const [name, addr] of Object.entries(addresses)) {
    const code = await provider.getCode(addr);
    console.log(name + ': ' + addr + ' - ' + (code !== '0x' ? 'DEPLOYED' : 'EMPTY'));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});