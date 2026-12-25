const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'services', 'pdfGenerator.js');
let content = fs.readFileSync(filePath, 'utf8');

console.log('Read file, length:', content.length);

// Find all template constants and their end positions
const templateMarkers = [
  { name: 'sC_intro', startMarker: 'const sC_intro = `', endMarker: '  </div>`;' },
  { name: 'sC_P2', startMarker: 'const sC_P2 = `', endMarker: '  </div>`;' },
  { name: 'sC_P3', startMarker: 'const sC_P3 = `', endMarker: '  </div>`;' },
  { name: 'sC_P4', startMarker: 'const sC_P4 = `', endMarker: '  </div>`;' },
  { name: 'sC_P5', startMarker: 'const sC_P5 = `', endMarker: '  </div>`;' },
  { name: 'sC_P6', startMarker: 'const sC_P6 = `', endMarker: '  </div>`;' },
  { name: 'sC_P7', startMarker: 'const sC_P7 = `', endMarker: '  </div>`;' },
  { name: 'sC_P8', startMarker: 'const sC_P8 = `', endMarker: '  </div>`;' },
  { name: 'sC_P9', startMarker: 'const sC_P9 = `', endMarker: '  </div>`;' },
];

const templates = {};

for (const tm of templateMarkers) {
  const start = content.indexOf(tm.startMarker);
  if (start === -1) {
    console.log(`NOT FOUND: ${tm.name}`);
    continue;
  }
  let end = content.indexOf(tm.endMarker, start);
  if (end === -1) {
    console.log(`END NOT FOUND: ${tm.name}`);
    continue;
  }
  end += tm.endMarker.length;
  templates[tm.name] = { start, end, startMarker: tm.startMarker, endMarker: tm.endMarker, content: content.slice(start, end) };
  console.log(`Found ${tm.name}: ${start} - ${end} (len=${end-start})`);
}

// Now replace each template with a factory function
// Process in reverse order to maintain positions
const sortedTemplates = Object.entries(templates).sort((a, b) => b[1].start - a[1].start);

for (const [name, tm] of sortedTemplates) {
  const templateContent = tm.content;
  const innerContent = templateContent.slice(tm.startMarker.length, -tm.endMarker.length);
  
  let factory;
  if (name === 'sC_intro') {
    factory = `// ═════════════════════════════════════════════════════════════════════════
// SECTION C — Factory Functions for Principle-wise Performance
// These are factory functions so they can access variables from buildBRSRHTML
// ══════════════════════════════════════════════════════════════════════════

const makeSC_intro = (params) => {
  const { orgName, fy, fyNext, LOGO_IMG_SM, brsr, fyLabel, fyPrevLabel, ph, nils, kvBlock, esc2 } = params;
  return \`` + innerContent + `\`;
};
`;
  } else {
    const num = name.replace('sC_P', '');
    factory = `const makeSC_P${num} = (params) => {
  const { orgName, fy, fyNext, LOGO_IMG_SM, brsr, fyLabel, fyPrevLabel, ph, nils, kvBlock, esc2, gv, fmt2, toArr2, p9, energyData, waterData, wasteData, waterDischargeRows, waterStressDischargeRows, verNote, verifier, gridEmissionFactor, gridEFVersion, pppRate, pppRateSource, scope1, scope2, scope3, s2Loc, prevS1, prevS2, revenueCr, revenuePPPM, totalGJ, renewableGJ, nonRenewGJ, prevGJ, withdrawKL, consumeKL, totalWasteKg, wc, profile } = params;
  return \`` + innerContent + `\`;
};
`;
  }
  
  content = content.slice(0, tm.start) + factory + content.slice(tm.end);
  console.log(`Replaced ${name} with factory function`);
}

// Now update the stitch section
const stitchStart = content.indexOf('return `<!DOCTYPE html>');
if (stitchStart === -1) {
  console.log('ERROR: Could not find return statement');
  process.exit(1);
}

let stitchEnd = content.indexOf('};', stitchStart);
if (stitchEnd === -1) {
  console.log('ERROR: Could not find end of function');
  process.exit(1);
}
stitchEnd += 2;

let stitch = content.slice(stitchStart, stitchEnd);

const replacements = {
  '${sC_intro}': '${makeSC_intro({ orgName, fy, fyNext, LOGO_IMG_SM, brsr, fyLabel, fyPrevLabel, ph, nils, kvBlock, esc2 })}',
  '${sC_P2}': '${makeSC_P2({ orgName, fy, fyNext, LOGO_IMG_SM, brsr, fyLabel, fyPrevLabel, ph, nils, kvBlock, esc2, gv, fmt2, toArr2, p9, energyData, waterData, wasteData, waterDischargeRows, waterStressDischargeRows, verNote, verifier, gridEmissionFactor, gridEFVersion, pppRate, pppRateSource, scope1, scope2, scope3, s2Loc, prevS1, prevS2, revenueCr, revenuePPPM, totalGJ, renewableGJ, nonRenewGJ, prevGJ, withdrawKL, consumeKL, totalWasteKg, wc, profile })}',
  '${sC_P3}': '${makeSC_P3({ orgName, fy, fyNext, LOGO_IMG_SM, brsr, fyLabel, fyPrevLabel, ph, nils, kvBlock, esc2, gv, fmt2, toArr2, p9, energyData, waterData, wasteData, waterDischargeRows, waterStressDischargeRows, verNote, verifier, gridEmissionFactor, gridEFVersion, pppRate, pppRateSource, scope1, scope2, scope3, s2Loc, prevS1, prevS2, revenueCr, revenuePPPM, totalGJ, renewableGJ, nonRenewGJ, prevGJ, withdrawKL, consumeKL, totalWasteKg, wc, profile })}',
  '${sC_P4}': '${makeSC_P4({ orgName, fy, fyNext, LOGO_IMG_SM, brsr, fyLabel, fyPrevLabel, ph, nils, kvBlock, esc2, gv, fmt2, toArr2, p9, energyData, waterData, wasteData, waterDischargeRows, waterStressDischargeRows, verNote, verifier, gridEmissionFactor, gridEFVersion, pppRate, pppRateSource, scope1, scope2, scope3, s2Loc, prevS1, prevS2, revenueCr, revenuePPPM, totalGJ, renewableGJ, nonRenewGJ, prevGJ, withdrawKL, consumeKL, totalWasteKg, wc, profile })}',
  '${sC_P5}': '${makeSC_P5({ orgName, fy, fyNext, LOGO_IMG_SM, brsr, fyLabel, fyPrevLabel, ph, nils, kvBlock, esc2, gv, fmt2, toArr2, p9, energyData, waterData, wasteData, waterDischargeRows, waterStressDischargeRows, verNote, verifier, gridEmissionFactor, gridEFVersion, pppRate, pppRateSource, scope1, scope2, scope3, s2Loc, prevS1, prevS2, revenueCr, revenuePPPM, totalGJ, renewableGJ, nonRenewGJ, prevGJ, withdrawKL, consumeKL, totalWasteKg, wc, profile })}',
  '${sC_P6}': '${makeSC_P6({ orgName, fy, fyNext, LOGO_IMG_SM, brsr, fyLabel, fyPrevLabel, ph, nils, kvBlock, esc2, gv, fmt2, toArr2, p9, energyData, waterData, wasteData, waterDischargeRows, waterStressDischargeRows, verNote, verifier, gridEmissionFactor, gridEFVersion, pppRate, pppRateSource, scope1, scope2, scope3, s2Loc, prevS1, prevS2, revenueCr, revenuePPPM, totalGJ, renewableGJ, nonRenewGJ, prevGJ, withdrawKL, consumeKL, totalWasteKg, wc, profile })}',
  '${sC_P7}': '${makeSC_P7({ orgName, fy, fyNext, LOGO_IMG_SM, brsr, fyLabel, fyPrevLabel, ph, nils, kvBlock, esc2, gv, fmt2, toArr2, p9, energyData, waterData, wasteData, waterDischargeRows, waterStressDischargeRows, verNote, verifier, gridEmissionFactor, gridEFVersion, pppRate, pppRateSource, scope1, scope2, scope3, s2Loc, prevS1, prevS2, revenueCr, revenuePPPM, totalGJ, renewableGJ, nonRenewGJ, prevGJ, withdrawKL, consumeKL, totalWasteKg, wc, profile })}',
  '${sC_P8}': '${makeSC_P8({ orgName, fy, fyNext, LOGO_IMG_SM, brsr, fyLabel, fyPrevLabel, ph, nils, kvBlock, esc2, gv, fmt2, toArr2, p9, energyData, waterData, wasteData, waterDischargeRows, waterStressDischargeRows, verNote, verifier, gridEmissionFactor, gridEFVersion, pppRate, pppRateSource, scope1, scope2, scope3, s2Loc, prevS1, prevS2, revenueCr, revenuePPPM, totalGJ, renewableGJ, nonRenewGJ, prevGJ, withdrawKL, consumeKL, totalWasteKg, wc, profile })}',
  '${sC_P9}': '${makeSC_P9({ orgName, fy, fyNext, LOGO_IMG_SM, brsr, fyLabel, fyPrevLabel, ph, nils, kvBlock, esc2, gv, fmt2, toArr2, p9, energyData, waterData, wasteData, waterDischargeRows, waterStressDischargeRows, verNote, verifier, gridEmissionFactor, gridEFVersion, pppRate, pppRateSource, scope1, scope2, scope3, s2Loc, prevS1, prevS2, revenueCr, revenuePPPM, totalGJ, renewableGJ, nonRenewGJ, prevGJ, withdrawKL, consumeKL, totalWasteKg, wc, profile })}',
};

for (const [old, newStr] of Object.entries(replacements)) {
  stitch = stitch.replace(old, newStr);
}

content = content.slice(0, stitchStart) + stitch + content.slice(stitchEnd);

fs.writeFileSync(filePath, content);
console.log('Successfully wrote fixed pdfGenerator.js');