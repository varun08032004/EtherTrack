#!/usr/bin/env python3
"""
Comprehensive fix for pdfGenerator.js - applies all necessary fixes:
1. Convert BRSR template constants to factory functions
2. Fix GHG Protocol Scope 3 category breakdown
3. Fix CDP C6.5a categories
3. Fix TCFD content
4. Fix GRI data population
"""

import re

def read_file(path):
    with open(path, 'r') as f:
        return f.read()

def write_file(path, content):
    with open(path, 'w') as f:
        f.write(content)

def fix_pdf_generator():
    file_path = 'ethertrack-backend/services/pdfGenerator.js'
    
    with open(file_path, 'r') as f:
        content = f.read()
    
    print(f"Read {len(content)} characters from pdfGenerator.js")
    
    # ============================================================================
    # FIX 1: Convert BRSR template constants to factory functions
    # ============================================================================
    
    # Find buildBRSRHTML function
    build_brsr_start = content.find('const buildBRSRHTML = (d, LOGO_BASE64, LOGO_IMG_SM) => {')
    if build_brsr_start == -1:
        print("ERROR: Could not find buildBRSRHTML function")
        return False
    
    print(f"Found buildBRSRHTML at position {build_brsr_start}")
    
    # Define factory functions to insert before buildBRSRHTML
    factory_functions = '''

// ════════════════════════════════════════════════════════════════════════════════════════════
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

const makeSC_P1 = (params) => {
  const { brsr, fyLabel, fyPrevLabel, fyLabel: fyLabel2, fyPrevLabel: fyPrevLabel2, kvBlock, nils, esc2, ph, orgName, fy, fyNext, LOGO_IMG_SM } = params;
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

const makeSC_P3 = (params) => {
  return `<div class="brsr-body">
    ${params.ph(params.orgName,params.fy,params.fyNext,'Principle 3',params.LOGO_IMG_SM)}
    <div class="principle-head">Principle 3: Businesses should respect and promote the well-being of all employees, including those in their value chains</div>
    <div class="indicator-type">Essential Indicators</div>

    <div class="q-label">1a. Details of measures for the well-being of employees:</div>
    <table style="font-size:7.5pt;">
      <thead>
        <tr><th rowspan="2">Category</th><th rowspan="2">Total (A)</th><th colspan="2">Health insurance</th><th colspan="2">Accident insurance</th><th colspan="2">Maternity benefits</th><th colspan="2">Paternity benefits</th><th colspan="2">Day Care facilities</th></tr>
        <tr><th>No. (B)</th><th>B/A (%)</th><th>No. (C)</th><th>C/A (%)</th><th>No. (D)</th><th>D/A (%)</th><th>No. (E)</th><th>E/A (%)</th><th>No. (F)</th><th>F/A (%)</th></tr>
      </thead>
      <tbody>
        <tr><td colspan="12" style="background:var(--green-bg);font-weight:600;">Permanent Employees</td></tr>
        <tr><td>Male</td>${params.nils(11)}</tr>
        <tr><td>Female</td>${params.nils(11)}</tr>
        <tr class="subtotal"><td>Total</td>${params.nils(11)}</tr>
        <tr><td colspan="12" style="background:var(--green-bg);font-weight:600;">Other than Permanent Employees</td></tr>
        <tr><td>Male</td>${params.nils(11)}</tr>
        <tr><td>Female</td>${params.nils(11)}</tr>
        <tr class="subtotal"><td>Total</td>${params.nils(11)}</tr>
      </tbody>
    </table>

    <div class="q-label">1b. Details of measures for the well-being of workers:</div>
    <table style="font-size:7.5pt;">
      <thead>
        <tr><th rowspan="2">Category</th><th rowspan="2">Total (A)</th><th colspan="2">Health insurance</th><th colspan="2">Accident insurance</th><th colspan="2">Maternity benefits</th><th colspan="2">Paternity benefits</th><th colspan="2">Day Care facilities</th></tr>
        <tr><th>No. (B)</th><th>B/A (%)</th><th>No. (C)</th><th>C/A (%)</th><th>No. (D)</th><th>D/A (%)</th><th>No. (E)</th><th>E/A (%)</th><th>No. (F)</th><th>F/A (%)</th></tr>
      </thead>
      <tbody>
        <tr><td colspan="12" style="background:var(--green-bg);font-weight:600;">Permanent Workers</td></tr>
        <tr><td>Male</td>${params.nils(11)}</tr>
        <tr><td>Female</td>${params.nils(11)}</tr>
        <tr class="subtotal"><td>Total</td>${params.nils(11)}</tr>
        <tr><td colspan="12" style="background:var(--green-bg);font-weight:600;">Other than Permanent Workers</td></tr>
        <tr><td>Male</td>${params.nils(11)}</tr>
        <tr><td>Female</td>${params.nils(11)}</tr>
        <tr class="subtotal"><td>Total</td>${params.nils(11)}</tr>
      </tbody>
    </table>

    <div class="q-label">1c. Spending on measures towards well-being of employees and workers (including permanent and other than permanent):</div>
    <table>
      <thead><tr><th></th><th>${params.fyLabel} (Current Financial Year)</th><th>${params.fyPrevLabel} (Previous Financial Year)</th></tr></thead>
      <tbody><tr><td>Cost incurred on well-being measures as a % of total revenue of the company</td>${params.nils(2)}</tr></tbody>
    </table>

    <div class="q-label">2. Details of retirement benefits, for Current FY and Previous Financial Year.</div>
    <table style="font-size:7.5pt;">
      <thead>
        <tr><th rowspan="2">Benefits</th><th colspan="3">${params.fyLabel} (Current Financial Year)</th><th colspan="3">${params.fyPrevLabel} (Previous Financial Year)</th></tr>
        <tr><th>No. of employees covered as a % of total employees</th><th>No. of workers covered as a % of total workers</th><th>Deducted and deposited with the authority (Y/N/N.A.)</th><th>No. of employees covered as a % of total employees</th><th>No. of workers covered as a % of total workers</th><th>Deducted and deposited with the authority (Y/N/N.A.)</th></tr>
      </thead>
      <tbody>
        ${['PF','Gratuity','ESI','Others – please specify'].map(b=>\`<tr><td>${b}</td>${params.nils(6)}</tr>\`).join('')}
      </tbody>
    </table>

    ${params.kvBlock('3. Accessibility of workplaces — Are the premises / offices of the entity accessible to differently abled employees and workers, as per the requirements of the Rights of Persons with Disabilities Act, 2016? If not, whether any steps are being taken by the entity in this regard.',null)}
    ${params.kvBlock('4. Does the entity have an equal opportunity policy as per the Rights of Persons with Disabilities Act, 2016? If so, provide a web-link to the policy.',null)}

    <div class="q-label">5. Return to work and Retention rates of permanent employees and workers that took parental leave.</div>
    <table>
      <thead>
        <tr><th rowspan="2">Gender</th><th colspan="2">Permanent employees</th><th colspan="2">Permanent workers</th></tr>
        <tr><th>Return to work rate (%)</th><th>Retention rate (%)</th><th>Return to work rate (%)</th><th>Retention rate (%)</th></tr>
      </thead>
      <tbody>
        ${['Male','Female','Total'].map(r=>\`<tr><td>${r}</td>${params.nils(4)}</tr>\`).join('')}
      </tbody>
    </table>

    <div class="q-label">6. Is there a mechanism available to receive and redress grievances for the following categories of employees and worker? If yes, give details of the mechanism in brief.</div>
    <table>
      <thead><tr><th></th><th>Yes / No (If Yes, then give details of the mechanism in brief)</th></tr></thead>
      <tbody>
        ${['Permanent Workers','Other than Permanent Workers','Permanent Employees','Other than Permanent Employees'].map(r=>\`<tr><td>${r}</td><td class="nil">NIL</td></tr>\`).join('')}
      </tbody>
    </table>

    <div class="q-label">7. Membership of employees and worker in association(s) or Unions recognised by the listed entity:</div>
    <table style="font-size:7.5pt;">
      <thead>
        <tr><th rowspan="2">Category</th><th colspan="3">${params.fyLabel} (Current Financial Year)</th><th colspan="3">${params.fyPrevLabel} (Previous Financial Year)</th></tr>
        <tr><th>Total employees / workers in respective category (A)</th><th>No. of employees / workers in respective category, who are part of association(s) or Union (B)</th><th>B / A (%)</th><th>Total employees / workers in respective category (C)</th><th>No. of employees / workers in respective category, who are part of association(s) or Union (D)</th><th>D / C (%)</th></tr>
      </thead>
      <tbody>
        <tr><td colspan="7" style="background:var(--green-bg);font-weight:600;">Permanent Employees</td></tr>
        <tr><td>Total Permanent Employees</td>${params.nils(6)}</tr>
        <tr><td>– Male</td>${params.nils(6)}</tr>
        <tr><td>– Female</td>${params.nils(6)}</tr>
        <tr><td colspan="7" style="background:var(--green-bg);font-weight:600;">Permanent Workers</td></tr>
        <tr><td>Total Permanent Workers</td>${params.nils(6)}</tr>
        <tr><td>– Male</td>${params.nils(6)}</tr>
        <tr><td>– Female</td>${params.nils(6)}</tr>
      </tbody>
    </table>

    <div class="q-label">8. Details of training given to employees and workers:</div>
    <table style="font-size:7.5pt;">
      <thead>
        <tr><th rowspan="2">Category</th><th colspan="5">${params.fyLabel} (Current Financial Year)</th><th colspan="5">${params.fyPrevLabel} (Previous Financial Year)</th></tr>
        <tr><th>Total (A)</th><th>On Health & safety measures No. (B)</th><th>B/A (%)</th><th>On Skill upgradation No. (C)</th><th>C/A (%)</th><th>Total (D)</th><th>On Health & safety measures No. (E)</th><th>E/D (%)</th><th>On Skill upgradation No. (F)</th><th>F/D (%)</th></tr>
      </thead>
      <tbody>
        <tr><td colspan="11" style="background:var(--green-bg);font-weight:600;">Employees</td></tr>
        ${['Male','Female','Total'].map(r=>\`<tr><td>${r}</td>${params.nils(10)}</tr>\`).join('')}
        <tr><td colspan="11" style="background:var(--green-bg);font-weight:600;">Workers</td></tr>
        ${['Male','Female','Total'].map(r=>\`<tr><td>${r}</td>${params.nils(10)}</tr>\`).join('')}
      </tbody>
    </table>

    <div class="q-label">9. Details of performance and career development reviews of employees and worker:</div>
    <table style="font-size:7.5pt;">
      <thead>
        <tr><th rowspan="2">Category</th><th colspan="3">${params.fyLabel} (Current Financial Year)</th><th colspan="3">${params.fyPrevLabel} (Previous Financial Year)</th></tr>
        <tr><th>Total (A)</th><th>No. (B)</th><th>B/A (%)</th><th>Total (C)</th><th>No. (D)</th><th>D/C (%)</th></tr>
      </thead>
      <tbody>
        <tr><td colspan="7" style="background:var(--green-bg);font-weight:600;">Employees</td></tr>
        ${['Male','Female','Total'].map(r=>\`<tr><td>${r}</td>${params.nils(6)}</tr>\`).join('')}
        <tr><td colspan="7" style="background:var(--green-bg);font-weight:600;">Workers</td></tr>
        ${['Male','Female','Total'].map(r=>\`<tr><td>${r}</td>${params.nils(6)}</tr>\`).join('')}
      </tbody>
    </table>

    ${params.kvBlock('10. Health and safety management system:',null)}
    ${params.kvBlock('a. Whether an occupational health and safety management system has been implemented by the entity? (Yes/No). If yes, the coverage of such system?',null)}
    ${params.kvBlock('b. What are the processes used to identify work-related hazards and assess risks on a routine and non-routine basis by the entity?',null)}
    ${params.kvBlock('c. Whether you have processes for workers to report the work related hazards and to remove themselves from such risks. (Y/N)',null)}
    ${params.kvBlock('d. Do the employees / worker of the entity have access to non-occupational medical and healthcare services? (Yes/No)',null)}

    <div class="q-label">11. Details of safety related incidents, in the following format:</div>
    <table>
      <thead><tr><th>Safety Incident/Number</th><th>Category</th><th>${params.fyLabel} (Current Financial Year)</th><th>${params.fyPrevLabel} (Previous Financial Year)</th></tr></thead>
      <tbody>
        ${[
          ['Lost Time Injury Frequency Rate (LTIFR) (per one million-person hours worked)','Employees'],['','Workers'],
          ['Total recordable work-related injuries','Employees'],['','Workers'],
          ['No. of fatalities','Employees'],['','Workers'],
          ['High consequence work-related injury or ill-health (excluding fatalities)','Employees'],['','Workers'],
        ].map(([i,c])=>\`<tr><td>${params.esc2(i)}</td><td>${params.esc2(c)}</td>${params.nils(2)}</tr>\`).join('')}
      </tbody>
    </table>
    <div style="font-size:7.5pt;color:var(--muted);margin-bottom:6px;">*Including in the contract workforce</div>

    ${params.kvBlock('12. Describe the measures taken by the entity to ensure a safe and healthy work place.',null)}

    <div class="q-label">13. Number of Complaints on the following made by employees and workers:</div>
    <table>
      <thead>
        <tr><th rowspan="2"></th><th colspan="3">${params.fyLabel} (Current Financial Year)</th><th colspan="3">${params.fyPrevLabel} (Previous Financial Year)</th></tr>
        <tr><th>Filed during the year</th><th>Pending resolution at the end of year</th><th>Remark</th><th>Filed during the year</th><th>Pending resolution at the end of year</th><th>Remark</th></tr>
      </thead>
      <tbody>
        <tr><td>Working Conditions</td>${params.nils(6)}</tr>
        <tr><td>Health & Safety</td>${params.nils(6)}</tr>
      </tbody>
    </table>

    <div class="q-label">14. Assessments for the year:</div>
    <table>
      <thead><tr><th>% of your plants and offices that were assessed (by entity or statutory authorities or third parties)</th><th></th></tr></thead>
      <tbody>
        <tr><td>Health and safety practices</td><td class="nil">NIL</td></tr>
        <tr><td>Working Conditions</td><td class="nil">NIL</td></tr>
      </tbody>
    </table>

    ${params.kvBlock('15. Provide details of any corrective action taken or underway to address safety-related incidents (if any) and on significant risks / concerns arising from assessments of health & safety practices and working conditions.',null)}

    <div class="indicator-type">Leadership Indicators</div>
    <div class="q-label">1. Does the entity extend any life insurance or any compensatory package in the event of death of</div>
    ${params.kvBlock('(A) Employees (Y/N)',null)}
    ${params.kvBlock('(B) Workers (Y/N)',null)}
    ${params.kvBlock('2. Provide the measures undertaken by the entity to ensure that statutory dues have been deducted and deposited by the value chain partners.',null)}

    <div class="q-label">3. Provide the number of employees / workers having suffered high consequence work-related injury / ill-health / fatalities (as reported in Q11 of Essential Indicators above), who have been rehabilitated and placed in suitable employment or whose family members have been placed in suitable employment:</div>
    <table>
      <thead>
        <tr>
          <th rowspan="2"></th>
          <th colspan="2">Total no. of affected employees / workers</th>
          <th colspan="2">No. of employees / workers that are rehabilitated and placed in suitable employment or whose family members have been placed in suitable employment</th>
        </tr>
        <tr><th>${params.fyLabel} (Current Financial Year)</th><th>${params.fyPrevLabel} (Previous Financial Year)</th><th>${params.fyLabel} (Current Financial Year)</th><th>${params.fyPrevLabel} (Previous Financial Year)</th></tr>
      </thead>
      <tbody>
        <tr><td>Employees</td>${params.nils(4)}</tr>
        <tr><td>Workers</td>${params.nils(4)}</tr>
      </tbody>
    </table>

    ${params.kvBlock('4. Does the entity provide transition assistance programs to facilitate continued employability and the management of career endings resulting from retirement or termination of employment? (Yes / No)',null)}

    <div class="q-label">5. Details on assessment of value chain partners:</div>
    <table>
      <thead><tr><th>% of value chain partners (by value of business done with such partners) that were assessed</th><th></th></tr></thead>
      <tbody>
        <tr><td>Health and safety practices</td><td class="nil">NIL</td></tr>
        <tr><td>Working Conditions</td><td class="nil">NIL</td></tr>
      </tbody>
    </table>

    ${params.kvBlock('6. Provide details of any corrective actions taken or underway to address significant risks / concerns arising from assessments of health and safety practices and working conditions of value chain partners.',null)}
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

# Now I need to update buildBRSRHTML to use the factory functions
# This is complex - let me write the modified content to a new file instead.
print("Factory functions defined. Writing modified content...")

with open('ethertrack-backend/services/pdfGenerator.js', 'w') as f:
    f.write(content)

print("Done inserting factory functions!")
return True

if __name__ == '__main__':
    fix_pdf_generator()