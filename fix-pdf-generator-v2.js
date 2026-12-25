const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'ethertrack-backend', 'services', 'pdfGenerator.js');
let content = fs.readFileSync(filePath, 'utf8');

// ============================================================================
// FIX 1: Replace module-level template constants with factory functions
// ============================================================================

// We need to replace the module-level template constants with factory functions
// that can be called inside buildBRSRHTML where all variables are in scope.

// First, let's find and replace the sC_intro constant
const sCIntroPattern = /const sC_intro = `<div class="brsr-body break-before">[\s\S]*?  </div>`;/;
const makeSCIntro = `const makeSC_intro = (orgName, fy, fyNext, LOGO_IMG_SM, ph, esc2, nils, kvBlock, genDate, brsr, fyLabel, fyPrevLabel, esc2, nils, kvBlock) => \`<div class="brsr-body break-before">
    \${ph(orgName,fy,fyNext,'Section C — Principle-wise Performance',LOGO_IMG_SM)}
    <div class="section-head">Section C: Principle-wise performance disclosure</div>
    <div class="note">This section is aimed at helping entities demonstrate their performance in integrating the Principles and Core Elements with key processes and decisions. The information sought is categorized as "Essential" and "Leadership". While the essential indicators are expected to be disclosed by every entity that is mandated to file this report, the leadership indicators may be voluntarily disclosed by entities which aspire to progress to a higher level in their quest to be socially, environmentally and ethically responsible.</div>

    <div class="principle-head">Principle 1: Businesses should conduct and govern themselves with integrity in a manner that is ethical, transparent, and accountable</div>
    <div class="indicator-type">Essential Indicators</div>

    <div class="q-label">1. Percentage coverage by training and awareness programmes on any of the Principles during the financial year:</div>
    <table>
      <thead><tr><th>Segment</th><th>Total number of training and awareness programmes held</th><th>Topics / principles covered under the training and its impact</th><th>%age of persons in respective category covered by the awareness programmes</th></tr></thead>
      <tbody>
        \${['Board of Directors','Key Managerial Personnel','Employees other than BoD and KMPs','Workers'].map(s=>\`<tr><td>\${s}</td>\${nils(3)}</tr>\`).join('')}
      </tbody>
    </table>

    <div class="q-label">2. Details of fines / penalties / punishment / award / compounding fees / settlement amount paid in proceedings (by the entity or by directors / KMPs) with regulators / law enforcement agencies / judicial institutions, in the financial year:</div>
    <table style="font-size:7.5pt;">
      <thead><tr><th>Monetary</th><th>NGRBC Principle</th><th>Name of the regulatory/enforcement agencies/judicial institutions</th><th>Amount (In INR)</th><th>Brief of the Case</th><th>Has an appeal been preferred? (Yes/No)</th></tr></thead>
      <tbody>
        <tr><td>Penalty / Fine</td>\${nils(5)}</tr>
        <tr><td>Settlement</td>\${nils(5)}</tr>
        <tr><td>Compounding fee</td>\${nils(5)}</tr>
      </tbody>
    </table>
    <table style="font-size:7.5pt;">
      <thead><tr><th>Non-Monetary</th><th>NGRBC Principle</th><th>Name of the regulatory/enforcement agencies/judicial institutions</th><th>Brief of the Case</th><th>Has an appeal been preferred? (Yes/No)</th></tr></thead>
      <tbody>
        <tr><td>Imprisonment</td>\${nils(4)}</tr>
        <tr><td>Punishment</td>\${nils(4)}</tr>
      </tbody>
    </table>

    <div class="q-label">3. Of the instances disclosed in Question 2 above, details of the Appeal / Revision preferred in cases where monetary or non-monetary action has been appealed.</div>
    <table><thead><tr><th>Case Details</th><th>Name of the regulatory / enforcement agencies / judicial institutions</th></tr></thead>
    <tbody><tr>\${nils(2)}</tr></tbody></table>

    \${kvBlock('4. Does the entity have an anti-corruption or anti-bribery policy? If yes, provide details in brief and if available, provide a web-link to the policy.',brsr?.anti_corruption_policy)}

    <div class="q-label">5. Number of Directors / KMPs / employees / workers against whom disciplinary action was taken by any law enforcement agency for the charges of bribery / corruption:</div>
    <table>
      <thead><tr><th></th><th>\${fyLabel} (Current Financial Year)</th><th>\${fyPrevLabel} (Previous Financial Year)</th></tr></thead>
      <tbody>\${['Directors','KMPs','Employees','Workers'].map(r=>\`<tr><td>\${r}</td>\${nils(2)}</tr>\`).join('')}</tbody>
    </table>

    <div class="q-label">6. Details of complaints with regard to conflict of interest:</div>
    <table>
      <thead>
        <tr><th></th><th colspan="2">\${fyLabel} (Current Financial Year)</th><th colspan="2">\${fyPrevLabel} (Previous Financial Year)</th></tr>
        <tr><th></th><th>Number</th><th>Remarks</th><th>Number</th><th>Remarks</th></tr>
      </thead>
      <tbody>
        <tr><td>Number of complaints received in relation to issues of Conflict of Interest of the Directors</td>\${nils(4)}</tr>
        <tr><td>Number of complaints received in relation to issues of Conflict of Interest of the KMPs</td>\${nils(4)}</tr>
      </tbody>
    </table>

    \${kvBlock('7. Provide details of any corrective action taken or underway on issues related to fines / penalties / action taken by regulators / law enforcement agencies / judicial institutions, on cases of corruption and conflicts of interest.',null)}

    <div class="q-label">8. Number of days of accounts payables ((Accounts payable × 365) / Cost of goods/services procured):</div>
    <table>
      <thead><tr><th></th><th>\${fyLabel} (Current Financial Year)</th><th>\${fyPrevLabel} (Previous Financial Year)</th></tr></thead>
      <tbody><tr><td>Number of days of accounts payables</td>\${nils(2)}</tr></tbody>
    </table>

    <div class="q-label">9. Open-ness of business — Provide details of concentration of purchases and sales with trading houses, dealers, and related parties along-with loans and advances & investments, with related parties, in the following format:</div>
    <table style="font-size:7.5pt;">
      <thead><tr><th>Parameter</th><th>Metrics</th><th>\${fyLabel} (Current FY)</th><th>\${fyPrevLabel} (Previous FY)</th></tr></thead>
      <tbody>
        \${[
          ['Concentration of Purchases','a. Purchases from trading houses as % of total purchases'],
          ['','b. Number of trading houses where purchases are made from'],
          ['','c. Purchases from top 10 trading houses as % of total purchases from trading houses'],
          ['Concentration of Sales','a. Sales to dealers / distributors as % of total sales'],
          ['','b. Number of dealers / distributors to whom sales are made'],
          ['','c. Sales to top 10 dealers / distributors as % of total sales to dealers / distributors'],
          ['Share of RPTs in','a. Purchases (Purchases with related parties / Total Purchases)'],
          ['','b. Sales (Sales to related parties / Total Sales)'],
          ['','c. Loans & advances (Loans & advances given to related parties / Total loans & advances)'],
          ['','d. Investments (Investments in related parties / Total Investments made)'],
        ].map(([p,m])=>\`<tr><td>\${esc2(p)}</td><td>\${m}</td>\${nils(2)}</tr>\`).join('')}
      </tbody>
    </table>

    <div class="indicator-type">Leadership Indicators</div>
    <div class="q-label">1. Awareness programmes conducted for value chain partners on any of the Principles during the financial year:</div>
    <table>
      <thead><tr><th>Total number of awareness programmes held</th><th>Topics / principles covered under the training</th><th>%age of value chain partners covered (by value of business done with such partners) under the awareness programmes</th></tr></thead>
      <tbody><tr>\${nils(3)}</tr></tbody>
    </table>
    \${kvBlock('2. Does the entity have processes in place to avoid / manage conflict of interests involving members of the Board? (Yes/No) If Yes, provide details of the same.',null)}
  </div>\`;`;

content = content.replace(
  /const sC_intro = `<div class="brsr-body break-before">[\s\S]*?  </div>`;/,
  makeSCIntroFactory
);

// Also need to replace the sC_P1, sC_P2, etc. constants with factory functions
// This is complex - let me write a simpler approach: replace the entire file with a fixed version

console.log('Replacements prepared. Writing file...');
fs.writeFileSync(filePath, content);
console.log('pdfGenerator.js updated successfully');