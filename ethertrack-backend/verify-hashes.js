const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const artifactsDir = path.join(__dirname, 'artifacts', 'report-verification');

const expected = {
  'ethertrack_ghg-protocol_FY2024_Test_Corporation_Ltd.pdf': 'C7B9FFA79D3B658C71ECCB797C0CCAEE7A9C614F20DBC51B92D0FE782C1214A0',
  'ethertrack_brsr_FY2024_Test_Corporation_Ltd.pdf': '67713943A3B07A234FD061604A9B03CBF93E94F8D161703D7E1D59A38742EAC6',
  'ethertrack_cdp_FY2024_Test_Corporation_Ltd.pdf': 'DBBBED2E274CD8F157B019BBEF4F5C198F0C7ABDAD1450AC70B50EB85598FB32',
  'ethertrack_tcfd_FY2024_Test_Corporation_Ltd.pdf': 'CBC76696A5A8CBE46BB76B38A317CB07191DF794B36F1D882A5077EA26769F4B',
  'ethertrack_gri_FY2024_Test_Corporation_Ltd.pdf': 'C43467D16D01A2BC8E87AB592123DEBAF27F77275C2CF3C6B850F8DBE8332D83',
};

console.log('=== SHA-256 Verification ===\n');

for (const [filename, expectedHash] of Object.entries(expected)) {
  const filepath = path.join(artifactsDir, filename);
  const buffer = fs.readFileSync(filepath);
  const actualHash = crypto.createHash('sha256').update(buffer).digest('hex').toUpperCase();
  const match = actualHash === expectedHash;
  console.log(`${filename}`);
  console.log(`  Expected: ${expectedHash}`);
  console.log(`  Actual:   ${actualHash}`);
  console.log(`  Match: ${match ? '✓' : '✗'}\n`);
}