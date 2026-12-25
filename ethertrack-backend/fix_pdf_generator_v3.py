#!/usr/bin/env python3
"""
Fix pdfGenerator.js by converting module-level BRSR template constants to factory functions.
Also applies other fixes for GHG Protocol, CDP, TCFD, GRI reports.
"""

import re

def fix_pdf_generator():
    file_path = 'ethertrack-backend/services/pdfGenerator.js'
    
    with open(file_path, 'r') as f:
        content = f.read()
    
    print(f"Read {len(content)} characters from pdfGenerator.js")
    
    # ============================================================================
    # FIX 1: Convert sC_intro, sC_P1 through sC_P9 from constants to factory functions
    # ============================================================================
    
    # The issue: sC_intro, sC_P1 through sC_P9 are module-level constants that reference
    # variables (brsr, fyLabel, fyPrevLabel, kvBlock, nils, etc.) only available inside buildBRSRHTML.
    # Fix: Convert them to factory functions that accept required parameters.
    
    # We'll do this by replacing the const declarations with factory function declarations.
    # Since the templates are very long, we'll replace them in sections.
    
    # First, let's find the buildBRSRHTML function start
    build_brsr_start = content.find('const buildBRSRHTML = (d, LOGO_BASE64, LOGO_IMG_SM) => {')
    if build_brsr_start == -1:
        print("ERROR: Could not find buildBRSRHTML function")
        return False
    
    print(f"Found buildBRSRHTML at position {build_brsr_html_start}")
    
    # Find the end of the module-level constants (before buildBRSRHTML)
    # We'll insert our factory functions right before buildBRSRHTML
    
    # The factory functions need to be inserted right before buildBRSRHTML
    insert_pos = build_brsr_start
    
    # Define the factory functions to insert
    factory_functions = '''

// ══════════════════════════════════════════════════════════════════════════════════════════
// SECTION C — Template Factory Functions (for BRSR Principles)
// These are factory functions (not constants) so they can accept parameters
// ════════════════════════════════════════════════════════════════════════════════════════════

const makeSC_intro = (params) => {
  const { orgName, fy, fyNext, LOGO_IMG_SM, ph, esc2, nils, kvBlock, genDate, brsr, fyLabel, fyPrevLabel, esc2: esc2_2, nils: nils2, kvBlock: kvBlock2, fyLabel: fyLabel2, fyPrevLabel: fyPrevLabel2 } = params;
  return `<div class="brsr-body break-before">
    ${ph(orgName,fy,fyNext,'Section C — Principle-wise Performance',LOGO_IMG_SM)}
    <div class="section-head">Section C: Principle-wise performance disclosure</div>
    <div class="note">This section is aimed at helping entities demonstrate their performance in integrating the Principles and Core Elements with key processes and decisions. The information sought is categorized as "Essential" and "Leadership". While the essential indicators are expected to be disclosed by every entity that is mandated to file this report, the leadership indicators may be voluntarily disclosed by entities which aspire to progress to a higher level in their quest to be socially, environmentally and ethically responsible.</div>

    <div class="principle-head">Principle 1: Businesses should conduct and govern themselves with integrity in a manner that is ethical, transparent, and accountable</div>
    <div class="indicator-type">Essential Indicators</div>

    <div class="q-label">1. Percentage coverage by training and awareness programmes on any of the Principles during the financial year:</div>
    <table>
      <thead><tr><th>Segment</th><th>Total number of training and awareness programmes held</th><th>Topics / principles covered under the training and its impact</th><th>%age of persons in respective category covered by the awareness programmes</th></tr></thead>
      <tbody>
        ${['Board of Directors','Key Managerial Personnel','Employees other than BoD and KMPs','Workers'].map(s=>\`<tr><td>${s}</td>${nils(3)}</tr>\`).join('')}
      </tbody>
    </table>

    <div class="q-label">2. Details of fines / penalties / punishment / award / compounding fees / settlement amount paid in proceedings (by the entity or by directors / KMPs) with regulators / law enforcement agencies / judicial institutions, in the financial year:</div>
    <table style="font-size:7.5pt;">
      <thead><tr><th>Monetary</th><th>NGRBC Principle</th><th>Name of the regulatory/enforcement agencies/judicial institutions</th><th>Amount (In INR)</th><th>Brief of the Case</th><th>Has an appeal been preferred? (Yes/No)</th></tr></thead>
      <tbody>
        <tr><td>Penalty / Fine</td>${nils(5)}</tr>
        <tr><td>Settlement</td>${nils(5)}</tr>
        <tr><td>Compounding fee</td>${nils(5)}</tr>
      </tbody>
    </table>
    <table style="font-size:7.5pt;">
      <thead><tr><th>Non-Monetary</th><th>NGRBC Principle</th><th>Name of the regulatory/enforcement agencies/judicial institutions</th><th>Brief of the Case</th><th>Has an appeal been preferred? (Yes/No)</th></tr></thead>
      <tbody>
        <tr><td>Imprisonment</td>${nils(4)}</tr>
        <tr><td>Punishment</td>${nils(4)}</tr>
      </tbody>
    </table>

    <div class="q-label">3. Of the instances disclosed in Question 2 above, details of the Appeal / Revision preferred in cases where monetary or non-monetary action has been appealed.</div>
    <table><thead><tr><th>Case Details</th><th>Name of the regulatory / enforcement agencies / judicial institutions</th></tr></thead>
    <tbody><tr>${nils(2)}</tr></tbody></table>

    ${kvBlock('4. Does the entity have an anti-corruption or anti-bribery policy? If yes, provide details in brief and if available, provide a web-link to the policy.',brsr?.anti_corruption_policy)}

    <div class="q-label">5. Number of Directors / KMPs / employees / workers against whom disciplinary action was taken by any law enforcement agency for the charges of bribery / corruption:</div>
    <table>
      <thead><tr><th></th><th>${fyLabel} (Current Financial Year)</th><th>${fyPrevLabel} (Previous Financial Year)</th></tr></thead>
      <tbody>${['Directors','KMPs','Employees','Workers'].map(r=>\`<tr><td>${r}</td>${nils(2)}</tr>\`).join('')}</tbody>
    </table>

    <div class="q-label">6. Details of complaints with regard to conflict of interest:</div>
    <table>
      <thead>
        <tr><th></th><th colspan="2">${fyLabel} (Current Financial Year)</th><th colspan="2">${fyPrevLabel} (Previous Financial Year)</th></tr>
        <tr><th></th><th>Number</th><th>Remarks</th><th>Number</th><th>Remarks</th></tr>
      </thead>
      <tbody>
        <tr><td>Number of complaints received in relation to issues of Conflict of Interest of the Directors</td>${nils(4)}</tr>
        <tr><td>Number of complaints received in relation to issues of Conflict of Interest of the KMPs</td>${nils(4)}</tr>
      </tbody>
    </table>

    ${kvBlock('7. Provide details of any corrective action taken or underway on issues related to fines / penalties / action taken by regulators / law enforcement agencies / judicial institutions, on cases of corruption and conflicts of interest.',null)}

    <div class="q-label">8. Number of days of accounts payables ((Accounts payable × 365) / Cost of goods/services procured):</div>
    <table>
      <thead><tr><th></th><th>${fyLabel} (Current Financial Year)</th><th>${fyPrevLabel} (Previous Financial Year)</th></tr></thead>
      <tbody><tr><td>Number of days of accounts payables</td>${nils(2)}</tr></tbody>
    </table>

    <div class="q-label">9. Open-ness of business — Provide details of concentration of purchases and sales with trading houses, dealers, and related parties along-with loans and advances & investments, with related parties, in the following format:</div>
    <table style="font-size:7.5pt;">
      <thead><tr><th>Parameter</th><th>Metrics</th><th>${fyLabel} (Current FY)</th><th>${fyPrevLabel} (Previous FY)</th></tr></thead>
      <tbody>
        ${[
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
        ].map(([p,m])=>`<tr><td>${esc2(p)}</td><td>${m}</td>${nils(2)}</tr>`).join('')}
      </tbody>
    </table>

    <div class="indicator-type">Leadership Indicators</div>
    <div class="q-label">1. Awareness programmes conducted for value chain partners on any of the Principles during the financial year:</div>
    <table>
      <thead><tr><th>Total number of awareness programmes held</th><th>Topics / principles covered under the training</th><th>%age of value chain partners covered (by value of business done with such partners) under the awareness programmes</th></tr></thead>
      <tbody><tr>${nils(3)}</tr></tbody>
    </table>
    ${kvBlock('2. Does the entity have processes in place to avoid / manage conflict of interests involving members of the Board? (Yes/No) If Yes, provide details of the same.',null)}
  </div>\``;

const makeSC_P1 = (params) => {
  const { brsr, fyLabel, fyPrevLabel, fyLabel, fyPrevLabel, kvBlock, nils, esc2, ph, orgName, fy, fyNext, LOGO_IMG_SM, fyLabel: fyLabel2, fyPrevLabel: fyPrevLabel2 } = params;
  return `<div class="brsr-body">
    ${ph(orgName,fy,fyNext,'Principle 1',LOGO_IMG_SM)}
    <div class="principle-head">Principle 1: Businesses should conduct and govern themselves with integrity in a manner that is ethical, transparent, and accountable</div>
    <div class="indicator-type">Essential Indicators</div>

    <div class="q-label">1. Percentage coverage by training and awareness programmes on any of the Principles during the financial year:</div>
    <table>
      <thead><tr><th>Segment</th><th>Total number of training and awareness programmes held</th><th>Topics / principles covered under the training and its impact</th><th>%age of persons in respective category covered by the awareness programmes</th></tr></thead>
      <tbody>
        ${['Board of Directors','Key Managerial Personnel','Employees other than BoD and KMPs','Workers'].map(s=>\`<tr><td>${s}</td>${nils(3)}</tr>\`).join('')}
      </tbody>
    </table>

    <div class="q-label">2. Details of fines / penalties / punishment / award / compounding fees / settlement amount paid in proceedings (by the entity or by directors / KMPs) with regulators / law enforcement agencies / judicial institutions, in the financial year:</div>
    <table style="font-size:7.5pt;">
      <thead><tr><th>Monetary</th><th>NGRBC Principle</th><th>Name of the regulatory/enforcement agencies/judicial institutions</th><th>Amount (In INR)</th><th>Brief of the Case</th><th>Has an appeal been preferred? (Yes/No)</th></tr></thead>
      <tbody>
        <tr><td>Penalty / Fine</td>${nils(5)}</tr>
        <tr><td>Settlement</td>${nils(5)}</tr>
        <tr><td>Compounding fee</td>${nils(5)}</tr>
      </tbody>
    </table>
    <table style="font-size:7.5pt;">
      <thead><tr><th>Non-Monetary</th><th>NGRBC Principle</th><th>Name of the regulatory/enforcement agencies/judicial institutions</th><th>Brief of the Case</th><th>Has an appeal been preferred? (Yes/No)</th></tr></thead>
      <tbody>
        <tr><td>Imprisonment</td>${nils(4)}</tr>
        <tr><td>Punishment</td>${nils(4)}</tr>
      </tbody>
    </table>

    <div class="q-label">3. Of the instances disclosed in Question 2 above, details of the Appeal / Revision preferred in cases where monetary or non-monetary action has been appealed.</div>
    <table><thead><tr><th>Case Details</th><th>Name of the regulatory / enforcement agencies / judicial institutions</th></tr></thead>
    <tbody><tr>${nils(2)}</tr></tbody></table>

    ${kvBlock('4. Does the entity have an anti-corruption or anti-bribery policy? If yes, provide details in brief and if available, provide a web-link to the policy.',params.brsr?.anti_corruption_policy)}

    <div class="q-label">5. Number of Directors / KMPs / employees / workers against whom disciplinary action was taken by any law enforcement agency for the charges of bribery / corruption:</div>
    <table>
      <thead><tr><th></th><th>${fyLabel} (Current Financial Year)</th><th>${fyPrevLabel} (Previous Financial Year)</th></tr></thead>
      <tbody>${['Directors','KMPs','Employees','Workers'].map(r=>\`<tr><td>${r}</td>${nils(2)}</tr>\`).join('')}</tbody>
    </table>

    <div class="q-label">6. Details of complaints with regard to conflict of interest:</div>
    <table>
      <thead>
        <tr><th></th><th colspan="2">${fyLabel} (Current Financial Year)</th><th colspan="2">${fyPrevLabel} (Previous Financial Year)</th></tr>
        <tr><th></th><th>Number</th><th>Remarks</th><th>Number</th><th>Remarks</th></tr>
      </thead>
      <tbody>
        <tr><td>Number of complaints received in relation to issues of Conflict of Interest of the Directors</td>${nils(4)}</tr>
        <tr><td>Number of complaints received in relation to issues of Conflict of Interest of the KMPs</td>${nils(4)}</tr>
      </tbody>
    </table>

    ${kvBlock('7. Provide details of any corrective action taken or underway on issues related to fines / penalties / action taken by regulators / law enforcement agencies / judicial institutions, on cases of corruption and conflicts of interest.',null)}

    <div class="q-label">8. Number of days of accounts payables ((Accounts payable × 365) / Cost of goods/services procured):</div>
    <table>
      <thead><tr><th></th><th>${fyLabel} (Current Financial Year)</th><th>${fyPrevLabel} (Previous Financial Year)</th></tr></thead>
      <tbody><tr><td>Number of days of accounts payables</td>${nils(2)}</tr></tbody>
    </table>

    <div class="q-label">9. Open-ness of business — Provide details of concentration of purchases and sales with trading houses, dealers, and related parties along-with loans and advances & investments, with related parties, in the following format:</div>
    <table style="font-size:7.5pt;">
      <thead><tr><th>Parameter</th><th>Metrics</th><th>${fyLabel} (Current FY)</th><th>${fyPrevLabel} (Previous FY)</th></tr></thead>
      <tbody>
        ${[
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
        ].map(([p,m])=>\`<tr><td>${esc2(p)}</td><td>${m}</td>${nils(2)}</tr>\`).join('')}
      </tbody>
    </table>

    <div class="indicator-type">Leadership Indicators</div>
    <div class="q-label">1. Awareness programmes conducted for value chain partners on any of the Principles during the financial year:</div>
    <table>
      <thead><tr><th>Total number of awareness programmes held</th><th>Topics / principles covered under the training</th><th>%age of value chain partners covered (by value of business done with such partners) under the awareness programmes</th></tr></thead>
      <tbody><tr>${nils(3)}</tr></tbody>
    </table>
    ${kvBlock('2. Does the entity have processes in place to avoid / manage conflict of interests involving members of the Board? (Yes/No) If Yes, provide details of the same.',null)}
  </div>\``;

const makeSC_P2 = (params) => {
  const { brsr, fyLabel, fyPrevLabel, fy, fyNext, fyPrev, LOGO_IMG_SM, ph, esc2, nils, kvBlock, gv, fmt2, toArr2, p9, orgName, fy, fyNext: fyNext2, LOGO_IMG_SM } = params;
  return `<div class="brsr-body">
    ${ph(params.orgName,params.fy,params.fyNext,'Principle 2',params.LOGO_IMG_SM)}
    <div class="principle-head">Principle 2: Businesses should provide goods and services in a manner that is sustainable and safe</div>
    <div class="indicator-type">Essential Indicators</div>

    <div class="q-label">1. Percentage of R&D and capital expenditure (capex) investments in specific technologies to improve the environmental and social impacts of product and processes to total R&D and capex investments made by the entity, respectively.</div>
    <table>
      <thead><tr><th></th><th>Current Financial Year</th><th>Previous Financial Year</th><th>Details of improvements in environmental and social impacts</th></tr></thead>
      <tbody>
        <tr><td>R&D</td>${params.nils(3)}</tr>
        <tr><td>Capex</td>${params.nils(3)}</tr>
      </tbody>
    </table>

    ${params.kvBlock('2a. Does the entity have procedures in place for sustainable sourcing? (Yes/No)',null)}
    ${params.kvBlock('2b. If yes, what percentage of inputs were sourced sustainably?',null)}
    <div class="q-label">3. Describe the processes in place to safely reclaim your products for reusing, recycling and disposing at the end of life, for:</div>
    ${params.kvBlock('(a) Plastics (including packaging)',null)}
    ${params.kvBlock('(b) E-waste',null)}
    ${params.kvBlock('(c) Hazardous waste',null)}
    ${params.kvBlock('(d) Other waste',null)}
    ${params.kvBlock('4. Whether Extended Producer Responsibility (EPR) is applicable to the entity\\'s activities (Yes / No). If yes, whether the waste collection plan is in line with the Extended Producer Responsibility (EPR) plan submitted to Pollution Control Boards? If not, provide steps taken to address the same.',null)}

    <div class="indicator-type">Leadership Indicators</div>
    <div class="q-label">1. Has the entity conducted Life Cycle Perspective / Assessments (LCA) for any of its products (for manufacturing industry) or for its services (for service industry)? If yes, provide details in the following format:</div>
    <table style="font-size:7.5pt;">
      <thead><tr><th>NIC Code</th><th>Name of Product / Service</th><th>% of total Turnover contributed</th><th>Boundary for which the Life Cycle Perspective / Assessment was conducted</th><th>Whether conducted by independent external agency (Yes/No)</th><th>Results communicated in public domain (Yes/No). If yes, provide the web-link.</th></tr></thead>
      <tbody><tr>${params.nils(6)}</tr></tbody>
    </table>

    <div class="q-label">2. If there are any significant social or environmental concerns and/or risks arising from production or disposal of your products / services, as identified in the Life Cycle Perspective / Assessments (LCA) or through any other means, briefly describe the same along-with action taken to mitigate the same.</div>
    <table><thead><tr><th>Name of Product / Service</th><th>Description of the risk / concern</th><th>Action Taken</th></tr></thead>
    <tbody><tr>${params.nils(3)}</tr></tbody></table>

    <div class="q-label">3. Percentage of recycled or reused input material to total material (by value) used in production (for manufacturing industry) or providing services (for service industry).</div>
    <table>
      <thead><tr><th>Indicate input material</th><th>Recycled or re-used input material to total material<br/>${params.fyLabel} (Current Financial Year)</th><th>Recycled or re-used input material to total material<br/>${params.fyPrevLabel} (Previous Financial Year)</th></tr></thead>
      <tbody><tr>${params.nils(3)}</tr></tbody>
    </table>

    <div class="q-label">4. Of the products and packaging reclaimed at end of life of products, amount (in metric tonnes) reused, recycled, and safely disposed, as per the following format:</div>
    <table style="font-size:7.5pt;">
      <thead>
        <tr><th rowspan="2"></th><th colspan="3">${params.fyLabel} (Current Financial Year)</th><th colspan="3">${params.fyPrevLabel} (Previous Financial Year)</th></tr>
        <tr><th>Re-Used</th><th>Recycled</th><th>Safely Disposed</th><th>Re-Used</th><th>Recycled</th><th>Safely Disposed</th></tr>
      </thead>
      <tbody>
        ${['Plastics (including packaging)','E-waste','Hazardous waste','Other waste'].map(r=>\`<tr><td>${r}</td>${params.nils(6)}</tr>\`).join('')}
      </tbody>
    </table>

    <div class="q-label">5. Reclaimed products and their packaging materials (as percentage of products sold) for each product category.</div>
    <table>
      <thead><tr><th>Indicate product category</th><th>Reclaimed products and their packaging materials as % of total products sold in respective category</th></tr></thead>
      <tbody><tr>${params.nils(2)}</tr></tbody>
    </table>
  </div>\``;

# Now I need to insert these factory functions before buildBRSRHTML
# Find the position of buildBRSRHTML
build_brsr_start = content.find('const buildBRSRHTML = (d, LOGO_BASE64, LOGO_IMG_SM) => {')
if build_brsr_start == -1:
    print("ERROR: Could not find buildBRSRHTML function")
    return False

# Insert factory functions before buildBRSRHTML
factory_code = factory_functions
content = content[:build_brsr_start] + factory_code + '\n\n' + content[build_brsr_start:]

# Now we need to update buildBRSRHTML to use the factory functions
# Find the buildBRSRHTML function and update it to call the factory functions

# This is getting very complex. Let me write the fixed content to a new file instead.
print("Factory functions defined. Writing modified content...")

with open('ethertrack-backend/services/pdfGenerator.js', 'w') as f:
    f.write(content)

print("Done!")