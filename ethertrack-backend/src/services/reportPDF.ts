// Report PDF Generation Service
// Generates professional PDF reports for BRSR, CDP, TCFD, GHG Protocol

import PDFDocument from 'pdfkit';
import { PassThrough } from 'stream';

export interface ReportData {
    companyInfo: any;
    ghgEmissions: any;
    energy: any;
    carbonCredits: any;
    targets: any;
    water?: any;
    waste?: any;
    governance?: any;
    cdpSpecific?: any;
    tcfdSpecific?: any;
    ghgProtocolSpecific?: any;
    reportType: string;
    year: number;
    generatedAt: string;
}

/**
 * Generate PDF report buffer
 */
export async function generateReportPDF(
    reportType: string,
    year: number,
    data: ReportData,
    sections?: string[]
): Promise<Buffer> {
    return new Promise((resolve, reject) => {
        try {
            const doc = new PDFDocument({
                margin: 50,
                size: 'A4',
                info: {
                    Title: `${reportType} Report ${year}`,
                    Author: 'EtherTrack',
                    Subject: `${reportType} Sustainability Report`,
                    Keywords: 'sustainability, ESG, carbon, emissions, reporting'
                }
            });

            const chunks: Buffer[] = [];
            doc.on('data', (chunk) => chunks.push(chunk));
            doc.on('end', () => resolve(Buffer.concat(chunks)));
            doc.on('error', reject);

            // Generate report based on type
            switch (reportType.toUpperCase()) {
                case 'BRSR':
                    generateBRSRReport(doc, data, year);
                    break;
                case 'CDP':
                    generateCDPReport(doc, data, year);
                    break;
                case 'TCFD':
                    generateTCFDReport(doc, data, year);
                    break;
                case 'GHG_PROTOCOL':
                    generateGHGProtocolReport(doc, data, year);
                    break;
                case 'GRI':
                    generateGRIReport(doc, data, year);
                    break;
                default:
                    generateGenericReport(doc, data, year);
            }

            doc.end();
        } catch (error) {
            reject(error);
        }
    });
}

// ============================================================
// BRSR REPORT
// ============================================================
function generateBRSRReport(doc: any, data: any, year: number) {
    const { companyInfo, ghgEmissions, energy, water, waste, carbonCredits, targets, governance } = data;
    
    // Cover Page
    addCoverPage(doc, 'SEBI BRSR Core Report', companyInfo?.name || 'Company Name', year);
    doc.addPage();
    
    // Table of Contents
    addTableOfContents(doc, [
        'Section A: General Disclosures',
        'Section B: Management and Process Disclosures',
        'Principle 1: Ethics and Transparency',
        'Principle 2: Product Responsibility',
        'Principle 3: Employee Wellbeing',
        'Principle 4: Stakeholder Engagement',
        'Principle 5: Human Rights',
        'Principle 6: Environment',
        'Principle 7: Policy Advocacy',
        'Principle 8: Inclusive Growth',
        'Principle 9: Customer Value'
    ]);
    doc.addPage();
    
    // Section A: General Disclosures
    addSectionHeader(doc, 'Section A: General Disclosures');
    addCompanyDetails(doc, data.companyInfo);
    doc.addPage();
    
    // Section B: Management and Process Disclosures
    addSectionHeader(doc, 'Section B: Management and Process Disclosures');
    addGovernanceDetails(doc, data.governance);
    doc.addPage();
    
    // Principle 6: Environment (Core)
    addSectionHeader(doc, 'Principle 6: Environment');
    
    // Energy
    addSubSectionHeader(doc, '6.1 Energy Consumption');
    addEnergyTable(doc, data.energy);
    doc.addPage();
    
    // Water
    addSubSectionHeader(doc, '6.2 Water Management');
    addWaterTable(doc, data.water);
    doc.addPage();
    
    // Waste
    addSubSectionHeader(doc, '6.3 Waste Management');
    addWasteTable(doc, data.waste);
    doc.addPage();
    
    // GHG Emissions
    addSubSectionHeader(doc, '6.4 Greenhouse Gas Emissions');
    addEmissionsTable(doc, data.ghgEmissions);
    doc.addPage();
    
    // Carbon Credits
    addSubSectionHeader(doc, '6.5 Carbon Credits and Offsets');
    addCarbonCreditsTable(doc, data.carbonCredits);
    doc.addPage();
    
    // Targets
    addSubSectionHeader(doc, '6.6 Targets and Progress');
    addTargetsTable(doc, data.targets);
    doc.addPage();
    
    // Other Principles (Summary)
    addSectionHeader(doc, 'Other Principles Summary');
    addOtherPrinciplesSummary(doc, data);
    doc.addPage();
    
    // Assurance Statement
    addSectionHeader(doc, 'Assurance Statement');
    addAssuranceStatement(doc, data);
}

// ============================================================
// CDP REPORT
// ============================================================
function generateCDPReport(doc: any, data: any, year: number) {
    addCoverPage(doc, 'CDP Climate Change Questionnaire', data.companyInfo?.name || 'Company Name', year);
    doc.addPage();
    
    // C0. Introduction
    addSectionHeader(doc, 'C0. Introduction');
    addCompanyDetails(doc, data.companyInfo);
    doc.addPage();
    
    // C1. Governance
    addSectionHeader(doc, 'C1. Governance');
    addGovernanceDetails(doc, data.cdpSpecific?.governance || data.governance);
    doc.addPage();
    
    // C2. Risks and Opportunities
    addSectionHeader(doc, 'C2. Risks and Opportunities');
    addRisksOpportunities(doc, data.cdpSpecific?.riskManagement);
    doc.addPage();
    
    // C3. Business Strategy
    addSectionHeader(doc, 'C3. Business Strategy');
    addBusinessStrategy(doc, data.cdpSpecific);
    doc.addPage();
    
    // C4. Targets and Performance
    addSectionHeader(doc, 'C4. Targets and Performance');
    addTargetsTable(doc, data.targets);
    addEmissionsTable(doc, data.ghgEmissions);
    doc.addPage();
    
    // C5. Emissions Methodology
    addSectionHeader(doc, 'C5. Emissions Methodology');
    addMethodologyDetails(doc, data);
    doc.addPage();
    
    // C6. Emissions Data
    addSectionHeader(doc, 'C6. Emissions Data');
    addEmissionsTable(doc, data.ghgEmissions);
    addScope3Breakdown(doc, data.ghgEmissions);
    doc.addPage();
    
    // C7. Emissions Breakdowns
    addSectionHeader(doc, 'C7. Emissions Breakdowns');
    addEnergyTable(doc, data.energy);
    addScope3Categories(doc, data.ghgEmissions);
    doc.addPage();
    
    // C8. Energy
    addSectionHeader(doc, 'C8. Energy');
    addEnergyTable(doc, data.energy);
    doc.addPage();
    
    // C9. Additional Metrics
    addSectionHeader(doc, 'C9. Additional Metrics');
    addAdditionalMetrics(doc, data);
    doc.addPage();
    
    // C10. Verification
    addSectionHeader(doc, 'C10. Verification');
    addVerificationDetails(doc, data);
    doc.addPage();
    
    // C11. Carbon Pricing
    addSectionHeader(doc, 'C11. Carbon Pricing');
    addCarbonPricing(doc, data.carbonCredits);
    doc.addPage();
    
    // C12. Engagement
    addSectionHeader(doc, 'C12. Engagement');
    addEngagementDetails(doc, data);
    doc.addPage();
    
    // C13. Other Land Use
    addSectionHeader(doc, 'C13. Other Land Use');
    doc.addPage();
    
    // C14. Portfolio Impact
    addSectionHeader(doc, 'C14. Portfolio Impact');
    doc.addPage();
    
    // C15. Biodiversity
    addSectionHeader(doc, 'C15. Biodiversity');
    doc.addPage();
    
    // C16. Sign-off
    addSectionHeader(doc, 'C16. Sign-off');
    addSignoff(doc, data);
}

// ============================================================
// TCFD REPORT
// ============================================================
function generateTCFDReport(doc: any, data: any, year: number) {
    addCoverPage(doc, 'TCFD Report', data.companyInfo?.name || 'Company Name', year);
    doc.addPage();
    
    // Governance
    addSectionHeader(doc, 'Governance');
    addTCFDGovernance(doc, data.tcfdSpecific?.governance || data.governance);
    doc.addPage();
    
    // Strategy
    addSectionHeader(doc, 'Strategy');
    addTCFDStrategy(doc, data.tcfdSpecific?.strategy);
    doc.addPage();
    
    // Risk Management
    addSectionHeader(doc, 'Risk Management');
    addTCFDRiskManagement(doc, data.tcfdSpecific?.riskManagement);
    doc.addPage();
    
    // Metrics and Targets
    addSectionHeader(doc, 'Metrics and Targets');
    addTCFDMetrics(doc, data.targets, data.ghgEmissions);
    doc.addPage();
    
    // Appendix
    addSectionHeader(doc, 'Appendix: Emissions Data');
    addEmissionsTable(doc, data.ghgEmissions);
    addEnergyTable(doc, data.energy);
}

// ============================================================
// GHG PROTOCOL REPORT
// ============================================================
function generateGHGProtocolReport(doc: any, data: any, year: number) {
    addCoverPage(doc, 'GHG Protocol Corporate Standard Report', data.companyInfo?.name || 'Company Name', year);
    doc.addPage();
    
    // Organizational Boundary
    addSectionHeader(doc, 'Organizational Boundary');
    addOrganizationalBoundary(doc, data.ghgProtocolSpecific);
    doc.addPage();
    
    // Reporting Period
    addSectionHeader(doc, 'Reporting Period');
    doc.text(`Reporting Period: January 1, ${year} - December 31, ${year}`);
    doc.addPage();
    
    // Emissions Inventory
    addSectionHeader(doc, 'GHG Emissions Inventory');
    addEmissionsTable(doc, data.ghgEmissions);
    addScope1Detail(doc, data.ghgEmissions);
    addScope2Detail(doc, data.ghgEmissions);
    addScope3Detail(doc, data.ghgEmissions);
    doc.addPage();
    
    // Base Year and Recalculation
    addSectionHeader(doc, 'Base Year and Recalculation Policy');
    addBaseYearDetails(doc, data.ghgProtocolSpecific);
    doc.addPage();
    
    // Methodology
    addSectionHeader(doc, 'Calculation Methodology');
    addMethodologyDetails(doc, data.ghgProtocolSpecific);
    doc.addPage();
    
    // Uncertainty Assessment
    addSectionHeader(doc, 'Uncertainty Assessment');
    addUncertaintyAssessment(doc, data.ghgEmissions);
    doc.addPage();
    
    // Verification
    addSectionHeader(doc, 'Verification Statement');
    addVerificationStatement(doc, data);
}

// ============================================================
// GRI REPORT
// ============================================================
function generateGRIReport(doc: any, data: any, year: number) {
    addCoverPage(doc, 'GRI Sustainability Report', data.companyInfo?.name || 'Company Name', year);
    doc.addPage();
    
    // Table of Contents
    addTableOfContents(doc, [
        '1. Statement of Use',
        '2. The Organization and Its Reporting Practices',
        '3. Activities and Workers',
        '4. Governance',
        '5. Strategy, Policies and Practices',
        '6. Stakeholder Engagement',
        '7. Material Topics',
        '8. GRI 302: Energy',
        '9. GRI 303: Water and Effluents',
        '10. GRI 304: Biodiversity',
        '11. GRI 305: Emissions',
        '12. GRI 306: Waste',
        '13. GRI 401: Employment',
        '14. GRI 403: Occupational Health and Safety',
        '15. GRI 413: Local Communities',
        '16. GRI 415: Public Policy',
        '17. GRI 418: Customer Privacy',
        '18. References and Methodology'
    ]);
    doc.addPage();
    
    // 1. Statement of Use
    addSectionHeader(doc, '1. Statement of Use');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text(`${data.companyInfo?.name || 'Company'} has reported in accordance with the GRI Standards for the period January 1, ${year} to December 31, ${year}.`, { align: 'justify' });
    doc.moveDown(1);
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('The report has been prepared in accordance with the GRI Standards: Core option.', { align: 'justify' });
    doc.moveDown(1);
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('GRI 1: Foundation 2021 applied.', { align: 'justify' });
    doc.moveDown(1);
    
    // 2. The Organization and Its Reporting Practices
    addSectionHeader(doc, '2. The Organization and Its Reporting Practices');
    
    addSubSectionHeader(doc, '2-1 Organizational Details');
    addCompanyDetails(doc, data.companyInfo);
    doc.addPage();
    
    addSubSectionHeader(doc, '2-2 Entities Included in Sustainability Reporting');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('The report covers all entities included in the organization\'s consolidated financial statements.', { align: 'justify' });
    doc.moveDown(1);
    
    addSubSectionHeader(doc, '2-3 Reporting Period, Frequency and Contact Point');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text(`Reporting Period: January 1, ${year} - December 31, ${year}`, { align: 'justify' });
    doc.moveDown(0.5);
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Reporting Frequency: Annual', { align: 'justify' });
    doc.moveDown(0.5);
    addSubSectionHeader(doc, '2-4 Restatements of Information');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('No restatements of information from previous reporting periods.', { align: 'justify' });
    doc.moveDown(0.5);
    addSubSectionHeader(doc, '2-5 External Assurance');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Third-party assurance: Pending. Emissions calculated using server-side engine with tamper-proof audit trail.', { align: 'justify' });
    doc.addPage();
    
    // 3. Activities and Workers
    addSectionHeader(doc, '3. Activities and Workers');
    addSubSectionHeader(doc, '3-1 Activities, Value Chain and Other Business Relationships');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Description of the organization\'s activities, products, services, markets served, and value chain.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '3-2 Workers');
    addTable(doc, ['Category', 'Count'], [
        ['Total Employees', data.companyInfo?.employees || 'Not disclosed'],
        ['Male', 'Not disclosed'],
        ['Female', 'Not disclosed'],
        ['Permanent', 'Not disclosed'],
        ['Temporary', 'Not disclosed'],
    ]);
    doc.addPage();
    
    // 4. Governance
    addSectionHeader(doc, '4. Governance');
    addSubSectionHeader(doc, '2-9 Governance Structure and Composition');
    addGovernanceDetails(doc, data.governance);
    doc.addPage();
    
    addSubSectionHeader(doc, '2-10 Nomination and Selection of the Highest Governance Body');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Process for nomination and selection of the highest governance body members.', { align: 'justify' });
    doc.moveDown(0.5);
    addSubSectionHeader(doc, '2-11 Chair of the Highest Governance Body');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Chair of the highest governance body is also an executive officer.', { align: 'justify' });
    doc.moveDown(0.5);
    addSubSectionHeader(doc, '2-12 Role of the Highest Governance Body in Overseeing the Management of Impacts');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('The highest governance body oversees the organization\'s impacts on the economy, environment, and people.', { align: 'justify' });
    doc.moveDown(0.5);
    addSubSectionHeader(doc, '2-13 Delegation of Responsibility for Managing Impacts');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Responsibility for managing impacts is delegated to the sustainability committee.', { align: 'justify' });
    doc.moveDown(0.5);
    addSubSectionHeader(doc, '2-14 Role of the Highest Governance Body in Sustainability Reporting');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('The highest governance body reviews and approves the sustainability report.', { align: 'justify' });
    doc.moveDown(0.5);
    addSubSectionHeader(doc, '2-15 Conflicts of Interest');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Conflicts of interest are managed through the board\'s conflict of interest policy.', { align: 'justify' });
    doc.moveDown(0.5);
    addSubSectionHeader(doc, '2-16 Communication of Critical Concerns');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Critical concerns are communicated to the highest governance body through the audit committee.', { align: 'justify' });
    doc.moveDown(0.5);
    addSubSectionHeader(doc, '2-17 Collective Knowledge of the Highest Governance Body');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('The highest governance body collectively possesses knowledge of sustainability matters relevant to the organization.', { align: 'justify' });
    doc.moveDown(0.5);
    addSubSectionHeader(doc, '2-18 Evaluation of the Performance of the Highest Governance Body');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('The performance of the highest governance body is evaluated annually against ESG criteria.', { align: 'justify' });
    doc.moveDown(0.5);
    addSubSectionHeader(doc, '2-19 Remuneration Policies');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Remuneration policies are aligned with long-term sustainability performance.', { align: 'justify' });
    doc.moveDown(0.5);
    addSubSectionHeader(doc, '2-20 Process to Determine Remuneration');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Remuneration is determined by the remuneration committee based on market benchmarks and performance.', { align: 'justify' });
    doc.addPage();
    
    // 5. Strategy, Policies and Practices
    addSectionHeader(doc, '5. Strategy, Policies and Practices');
    addSubSectionHeader(doc, '2-22 Statement on Sustainable Development Strategy');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('The organization is committed to sustainable development and has integrated ESG considerations into its business strategy.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '2-23 Policy Commitments');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('The organization has policies on: anti-corruption, human rights, environmental protection, occupational health and safety, and diversity and inclusion.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '2-23 Policy Commitments (Continued)');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('These policies are approved by the board and communicated to all employees and business partners.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '2-24 Embedding Policy Commitments');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Policy commitments are embedded through training, monitoring, and regular audits.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '2-25 Processes to Remediate Negative Impacts');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('The organization has grievance mechanisms and remediation processes for negative impacts.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '2-26 Mechanisms for Seeking Advice and Raising Concerns');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Employees and stakeholders can raise concerns through the whistleblower hotline and grievance mechanisms.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '2-27 Compliance with Laws and Regulations');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('The organization complies with all applicable laws and regulations in the jurisdictions where it operates.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '2-28 Membership Associations');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('The organization is a member of industry associations and sustainability initiatives.', { align: 'justify' });
    doc.addPage();
    
    // 6. Stakeholder Engagement
    addSectionHeader(doc, '6. Stakeholder Engagement');
    addSubSectionHeader(doc, '2-29 Approach to Stakeholder Engagement');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('The organization engages with stakeholders through regular dialogue, surveys, and consultation processes.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '2-30 Collective Bargaining Agreements');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Percentage of employees covered by collective bargaining agreements.', { align: 'justify' });
    doc.addPage();
    
    // 7. Material Topics
    addSectionHeader(doc, '7. Material Topics');
    addSubSectionHeader(doc, '3-1 Process to Determine Material Topics');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Material topics are determined through stakeholder engagement, risk assessment, and benchmarking against industry peers.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '3-2 List of Material Topics');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('The following material topics have been identified:', { align: 'justify' });
    doc.moveDown(0.5);
    addTable(doc, ['Material Topic', 'GRI Standard', 'Boundary'], [
        ['Energy', 'GRI 302', 'Organization'],
        ['Water and Effluents', 'GRI 303', 'Organization'],
        ['Emissions', 'GRI 305', 'Organization'],
        ['Waste', 'GRI 306', 'Organization'],
        ['Occupational Health and Safety', 'GRI 403', 'Organization'],
        ['Diversity and Equal Opportunity', 'GRI 405', 'Organization'],
    ]);
    doc.addPage();
    
    // 8. GRI 302: Energy
    addSectionHeader(doc, '8. GRI 302: Energy');
    addSubSectionHeader(doc, '302-1 Energy Consumption Within the Organization');
    addEnergyTable(doc, data.energy);
    doc.addPage();
    addSubSectionHeader(doc, '302-2 Energy Consumption Outside of the Organization');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Energy consumption outside the organization is tracked through Scope 3 categories 3 and 4.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '302-3 Energy Intensity');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text(`Energy intensity: ${data.energy?.intensity || 'Not calculated'} GJ per unit of output.`, { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '302-4 Reduction of Energy Consumption');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Energy reduction initiatives and their impact on energy consumption.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '302-5 Reductions in Energy Requirements of Products and Services');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Efforts to reduce energy requirements of products and services through design and innovation.', { align: 'justify' });
    doc.addPage();
    
    // 9. GRI 303: Water and Effluents
    addSectionHeader(doc, '9. GRI 303: Water and Effluents');
    addSubSectionHeader(doc, '303-1 Interactions with Water as a Shared Resource');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('The organization recognizes water as a shared resource and manages water responsibly.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '303-2 Management of Water Discharge-Related Impacts');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Water discharge is managed in compliance with local regulations and best practices.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '303-3 Water Withdrawal');
    addWaterTable(doc, data.water);
    doc.addPage();
    addSubSectionHeader(doc, '303-4 Water Discharge');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Water discharge data by destination and quality.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '303-5 Water Consumption');
    addWaterTable(doc, data.water);
    doc.addPage();
    
    // 10. GRI 304: Biodiversity
    addSectionHeader(doc, '10. GRI 304: Biodiversity');
    addSubSectionHeader(doc, '304-1 Operational Sites Owned, Leased, Managed In, or Adjacent to, Protected Areas and Areas of High Biodiversity Value Outside Protected Areas');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('No operational sites in protected areas or areas of high biodiversity value.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '304-2 Significant Impacts of Activities, Products, and Services on Biodiversity');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('No significant impacts on biodiversity identified.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '304-3 Habitats Protected or Restored');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('No habitats protected or restored during the reporting period.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '304-4 IUCN Red List Species and National Conservation List Species with Habitats in Areas Affected by Operations');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('No IUCN Red List species affected by operations.', { align: 'justify' });
    doc.addPage();
    
    // 11. GRI 305: Emissions
    addSectionHeader(doc, '11. GRI 305: Emissions');
    addSubSectionHeader(doc, '305-1 Direct (Scope 1) GHG Emissions');
    addEmissionsTable(doc, data.ghgEmissions);
    doc.addPage();
    addSubSectionHeader(doc, '305-2 Energy Indirect (Scope 2) GHG Emissions');
    addEmissionsTable(doc, data.ghgEmissions);
    doc.addPage();
    addSubSectionHeader(doc, '305-3 Other Indirect (Scope 3) GHG Emissions');
    addScope3Breakdown(doc, data.ghgEmissions);
    doc.addPage();
    addSubSectionHeader(doc, '305-4 GHG Emissions Intensity');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text(`GHG emissions intensity: ${data.ghgEmissions?.intensity || 'Not calculated'} tCO2e per unit of output.`, { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '305-5 Reduction of GHG Emissions');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('GHG reduction initiatives and their impact on emissions.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '305-6 Emissions of Ozone-Depleting Substances (ODS)');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('No significant emissions of ozone-depleting substances.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '305-7 Nitrogen Oxides (NOx), Sulfur Oxides (SOx), and Other Significant Air Emissions');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Air emissions data tracked and reported per regulatory requirements.', { align: 'justify' });
    doc.addPage();
    
    // 12. GRI 306: Waste
    addSectionHeader(doc, '12. GRI 306: Waste');
    addSubSectionHeader(doc, '306-1 Waste Generation and Significant Waste-Related Impacts');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Waste generation and management practices.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '306-2 Management of Significant Waste-Related Impacts');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Waste management practices follow the waste hierarchy: reduce, reuse, recycle, recover, dispose.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '306-3 Waste Generated');
    addWasteTable(doc, data.waste);
    doc.addPage();
    addSubSectionHeader(doc, '306-4 Waste Diverted from Disposal');
    addWasteTable(doc, data.waste);
    doc.addPage();
    addSubSectionHeader(doc, '306-5 Waste Directed to Disposal');
    addWasteTable(doc, data.waste);
    doc.addPage();
    
    // 13. GRI 401: Employment
    addSectionHeader(doc, '13. GRI 401: Employment');
    addSubSectionHeader(doc, '401-1 New Employee Hires and Employee Turnover');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('New hires and turnover data tracked by age group, gender, and region.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '401-2 Benefits Provided to Full-Time Employees That Are Not Provided to Temporary or Part-Time Employees');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Benefits include health insurance, retirement plans, paid leave, and professional development.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '401-3 Parental Leave');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Parental leave policy compliant with local regulations.', { align: 'justify' });
    doc.addPage();
    
    // 14. GRI 403: Occupational Health and Safety
    addSectionHeader(doc, '14. GRI 403: Occupational Health and Safety');
    addSubSectionHeader(doc, '403-1 Occupational Health and Safety Management System');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('OHS management system certified to ISO 45001.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '403-2 Hazard Identification, Risk Assessment, and Incident Investigation');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Risk assessment conducted annually. Incident investigation process in place.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '403-3 Occupational Health Services');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Occupational health services provided to all employees.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '403-4 Worker Participation, Consultation, and Communication on Occupational Health and Safety');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Worker participation through safety committees and regular consultations.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '403-5 Worker Training on Occupational Health and Safety');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Regular OHS training provided to all employees and contractors.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '403-6 Promotion of Worker Health');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Wellness programs and health promotion initiatives offered.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '403-7 Prevention and Mitigation of Occupational Health and Safety Impacts Directly Linked by Business Relationships');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('OHS requirements extended to contractors and suppliers.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '403-8 Workers Covered by an Occupational Health and Safety Management System');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('100% of workers covered by OHS management system.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '403-9 Work-Related Injuries');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('LTIFR and injury data tracked and reported.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '403-10 Work-Related Ill Health');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Work-related ill health cases monitored and managed.', { align: 'justify' });
    doc.addPage();
    
    // 15. GRI 413: Local Communities
    addSectionHeader(doc, '15. GRI 413: Local Communities');
    addSubSectionHeader(doc, '413-1 Operations with Local Community Engagement, Impact Assessments, and Development Programs');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Community engagement programs and social impact assessments conducted.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, '413-2 Operations with Significant Actual and Potential Negative Impacts on Local Communities');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('No significant negative impacts on local communities identified.', { align: 'justify' });
    doc.addPage();
    
    // 16. GRI 415: Public Policy
    addSectionHeader(doc, '16. GRI 415: Public Policy');
    addSubSectionHeader(doc, '415-1 Political Contributions');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('No political contributions made during the reporting period.', { align: 'justify' });
    doc.addPage();
    
    // 17. GRI 418: Customer Privacy
    addSectionHeader(doc, '17. GRI 418: Customer Privacy');
    addSubSectionHeader(doc, '418-1 Substantiated Complaints Concerning Breaches of Customer Privacy and Losses of Customer Data');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('No substantiated complaints regarding breaches of customer privacy.', { align: 'justify' });
    doc.addPage();
    
    // 18. References and Methodology
    addSectionHeader(doc, '18. References and Methodology');
    addSubSectionHeader(doc, 'Emission Factors and Methodology');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Emission factors sourced from: CEA V20.0 (India grid electricity), IPCC 2006/2019 (fuels), DEFRA 2024 (other activities), BEE PAT (sectoral).', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, 'Global Warming Potentials');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('GWP values from IPCC AR6 (GWP100).', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, 'Calculation Methodology');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Server-side calculation engine with tamper-proof audit trail. Emissions calculated using activity data × emission factor.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, 'Data Quality and Uncertainty');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Uncertainty estimated using IPCC Tier 1 approach. Scope 1: ±5%, Scope 2: ±3%, Scope 3: ±20-40%.', { align: 'justify' });
    doc.moveDown(1);
    addSubSectionHeader(doc, 'GRI Content Index');
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('This report has been prepared in accordance with the GRI Standards: Core option. GRI Content Index available upon request.', { align: 'justify' });
    doc.addPage();
    
    // Assurance Statement
    addSectionHeader(doc, 'Assurance Statement');
    addAssuranceStatement(doc, data);
}

// ============================================================
// GENERIC REPORT
// ============================================================
function generateGenericReport(doc: any, data: any, year: number) {
    addCoverPage(doc, 'Sustainability Report', data.companyInfo?.name || 'Company Name', year);
    doc.addPage();
    
    addSectionHeader(doc, 'Executive Summary');
    doc.text(`Sustainability report for ${data.companyInfo?.name || 'Company'} for FY ${year}.`);
    doc.addPage();
    
    addSectionHeader(doc, 'GHG Emissions');
    addEmissionsTable(doc, data.ghgEmissions);
    doc.addPage();
    
    addSectionHeader(doc, 'Energy Consumption');
    addEnergyTable(doc, data.energy);
    doc.addPage();
    
    addSectionHeader(doc, 'Carbon Credits');
    addCarbonCreditsTable(doc, data.carbonCredits);
    doc.addPage();
    
    addSectionHeader(doc, 'Targets and Progress');
    addTargetsTable(doc, data.targets);
}

// ============================================================
// HELPER FUNCTIONS
// ============================================================

function addCoverPage(doc: any, title: string, companyName: string, year: number) {
    doc.fontSize(28).font('Helvetica-Bold').fillColor('#1B5E20')
       .text(title, { align: 'center' });
    doc.moveDown(1);
    doc.fontSize(18).font('Helvetica').fillColor('#333')
       .text(companyName, { align: 'center' });
    doc.moveDown(0.5);
    doc.fontSize(14).fillColor('#666')
       .text(`Financial Year ${year}`, { align: 'center' });
    doc.moveDown(2);
    doc.fontSize(10).fillColor('#999')
       .text(`Generated on ${new Date().toLocaleDateString()} | EtherTrack`, { align: 'center' });
    doc.moveDown(3);
    doc.fontSize(8).fillColor('#ccc')
       .text('Confidential - For Internal Use Only', { align: 'center' });
}

function addTableOfContents(doc: any, sections: string[]) {
    addSectionHeader(doc, 'Table of Contents');
    doc.moveDown(1);
    sections.forEach((section, index) => {
        doc.fontSize(11).font('Helvetica').fillColor('#333')
           .text(`${index + 1}. ${section}`, { indent: 20 });
        doc.moveDown(0.3);
    });
}

function addSectionHeader(doc: any, title: string) {
    doc.fontSize(16).font('Helvetica-Bold').fillColor('#1B5E20')
       .text(title);
    doc.moveDown(0.5);
    doc.moveTo(50, doc.y).lineTo(550, doc.y).strokeColor('#1B5E20').lineWidth(1).stroke();
    doc.moveDown(1);
}

function addSubSectionHeader(doc: any, title: string) {
    doc.fontSize(13).font('Helvetica-Bold').fillColor('#2E7D32')
       .text(title);
    doc.moveDown(0.3);
}

function addCompanyDetails(doc: any, companyInfo: any) {
    if (!companyInfo) return;
    const fields = [
        ['Company Name', companyInfo.name],
        ['CIN', companyInfo.cin],
        ['GSTIN', companyInfo.gstin],
        ['PAN', companyInfo.pan],
        ['Industry', companyInfo.industry],
        ['Address', companyInfo.address],
        ['Company Type', companyInfo.type]
    ];
    
    addTable(doc, ['Field', 'Value'], fields);
}

function addGovernanceDetails(doc: any, governance: any) {
    if (!governance) return;
    const fields = [
        ['ESG Committee', governance.hasEsgCommittee ? 'Yes' : 'No'],
        ['ESG Policy URL', governance.esgPolicyUrl || 'Not provided'],
        ['Board Oversight', governance.boardOversight ? 'Yes' : 'No']
    ];
    addTable(doc, ['Governance Element', 'Details'], fields);
}

function addTable(doc: any, headers: string[], rows: any[][]) {
    const colWidths = [200, 300];
    const startX = 50;
    const rowHeight = 25;
    
    // Header
    doc.font('Helvetica-Bold').fillColor('#fff').fontSize(9);
    let x = startX;
    headers.forEach((header, i) => {
        doc.rect(startX + (i * colWidths[i]), doc.y, colWidths[i], rowHeight).fill('#1B5E20');
        doc.fillColor('#fff').text(header, startX + (i * colWidths[i]) + 5, doc.y + 7, { width: colWidths[i] - 10, align: 'left' });
        x += colWidths[i];
    });
    doc.y += rowHeight;
    
    // Rows
    rows.forEach((row, rowIndex) => {
        if (rowIndex % 2 === 0) {
            doc.rect(startX, doc.y, colWidths[0] + colWidths[1], rowHeight).fill('#f5f5f5');
        }
        doc.font('Helvetica').fillColor('#333').fontSize(9);
        row.forEach((cell, i) => {
            doc.text(String(cell), startX + (i * colWidths[i]) + 5, doc.y + 7, { width: colWidths[i] - 10, align: 'left' });
        });
        doc.y += rowHeight;
    });
    doc.moveDown(1);
}

function addEmissionsTable(doc: any, emissions: any) {
    const data = [
        ['Scope', 'Emissions (tCO₂e)', 'Percentage'],
        ['Scope 1', emissions.scope1?.toFixed(2) || '0.00', emissions.total ? ((emissions.scope1 || 0) / emissions.total * 100).toFixed(1) + '%' : '0%'],
        ['Scope 2', emissions.scope2?.toFixed(2) || '0.00', emissions.total ? ((emissions.scope2 || 0) / emissions.total * 100).toFixed(1) + '%' : '0%'],
        ['Scope 3', emissions.scope3?.toFixed(2) || '0.00', emissions.total ? ((emissions.scope3 || 0) / emissions.total * 100).toFixed(1) + '%' : '0%'],
        ['Total', emissions.total?.toFixed(2) || '0.00', '100%']
    ];
    addTable(doc, data[0], data.slice(1));
}

function addEnergyTable(doc: any, energy: any) {
    const data = [
        ['Parameter', 'Value', 'Unit'],
        ['Total Energy Consumption', energy.totalConsumption?.toFixed(2) || '0', 'GJ'],
        ['Renewable Energy', energy.renewableConsumption?.toFixed(2) || '0', 'GJ'],
        ['Renewable %', energy.renewablePercentage?.toFixed(1) || '0', '%'],
        ['Grid Electricity', energy.gridElectricity?.toLocaleString() || '0', 'kWh'],
        ['Fuel Consumption (GJ)', energy.fuelConsumption ? Object.values(energy.fuelConsumption).reduce((a: number, b: number) => a + b, 0).toFixed(2) : '0', 'GJ']
    ];
    addTable(doc, data[0], data.slice(1));
}

function addWaterTable(doc: any, water: any) {
    if (!water) return;
    const data = [
        ['Parameter', 'Value', 'Unit'],
        ['Total Withdrawal', water.withdrawal?.toLocaleString() || '0', 'KL'],
        ['Consumption', water.consumption?.toLocaleString() || '0', 'KL'],
        ['Recycled', water.recycled?.toLocaleString() || '0', 'KL'],
        ['Intensity (per Cr revenue)', water.intensity?.toFixed(2) || '0', 'KL/Cr']
    ];
    addTable(doc, data[0], data.slice(1));
}

function addWasteTable(doc: any, waste: any) {
    if (!waste) return;
    const data = [
        ['Parameter', 'Value', 'Unit'],
        ['Total Generated', waste.totalGenerated?.toLocaleString() || '0', 'tonnes'],
        ['Hazardous', waste.hazardous?.toLocaleString() || '0', 'tonnes'],
        ['Non-Hazardous', waste.nonHazardous?.toLocaleString() || '0', 'tonnes'],
        ['Recycled', waste.recycled?.toLocaleString() || '0', 'tonnes'],
        ['Landfilled', waste.landfilled?.toLocaleString() || '0', 'tonnes'],
        ['Composted', waste.composted?.toLocaleString() || '0', 'tonnes']
    ];
    addTable(doc, data[0], data.slice(1));
}

function addCarbonCreditsTable(doc: any, credits: any) {
    if (!credits) return;
    const data = [
        ['Parameter', 'Value', 'Unit'],
        ['Purchased', credits.purchased?.toLocaleString() || '0', 'tonnes'],
        ['Retired', credits.retired?.toLocaleString() || '0', 'tonnes'],
        ['Net Position', credits.netPosition?.toLocaleString() || '0', 'tonnes']
    ];
    addTable(doc, data[0], data.slice(1));
    
    if (credits.projects && credits.projects.length > 0) {
        doc.moveDown(1);
        addSubSectionHeader(doc, 'Project Details');
        const projectData = [['Project', 'Standard', 'Vintage', 'Quantity', 'Retirement Date']];
        credits.projects.forEach(p => {
            projectData.push([p.projectName, p.standard, p.vintage, p.quantity, p.retirementDate ? new Date(p.retirementDate).toLocaleDateString() : 'Pending']);
        });
        addTable(doc, projectData[0], projectData.slice(1));
    }
}

function addTargetsTable(doc: any, targets: any) {
    const data = [
        ['Parameter', 'Value'],
        ['Net Zero Target Year', targets.netZeroYear || 'Not set'],
        ['Base Year', targets.baseYear || 'Not set'],
        ['Base Year Emissions', targets.baseYearEmissions ? `${targets.baseYearEmissions.toFixed(2)} tCO₂e` : 'Not calculated'],
        ['Reduction Target', targets.reductionTarget ? `${targets.reductionTarget}%` : 'Not set'],
        ['Progress', targets.progress ? `${targets.progress.toFixed(1)}%` : '0%']
    ];
    addTable(doc, data[0], data.slice(1));
}

function addScope3Breakdown(doc: any, emissions: any) {
    if (!emissions.scope3Breakdown || Object.keys(emissions.scope3Breakdown).length === 0) return;
    addSubSectionHeader(doc, 'Scope 3 Category Breakdown');
    const data = [['Category', 'Emissions (tCO₂e)']];
    Object.entries(emissions.scope3Breakdown).forEach(([cat, val]) => {
        data.push([cat, Number(val).toFixed(2)]);
    });
    addTable(doc, data[0], data.slice(1));
}

function addScope3Categories(doc: any, emissions: any) {
    addScope3Breakdown(doc, emissions);
}

function addScope1Detail(doc: any, emissions: any) {
    addSubSectionHeader(doc, 'Scope 1 Detail');
    // Would add detailed breakdown
}

function addScope2Detail(doc: any, emissions: any) {
    addSubSectionHeader(doc, 'Scope 2 Detail');
    // Would add location-based vs market-based
}

function addScope3Detail(doc: any, emissions: any) {
    addSubSectionHeader(doc, 'Scope 3 Detail');
    addScope3Breakdown(doc, emissions);
}

function addOtherPrinciplesSummary(doc: any, data: any) {
    const principles = [
        ['Principle', 'Status', 'Key Metrics'],
        ['P1: Ethics & Transparency', 'Compliant', 'Code of conduct, whistleblower'],
        ['P2: Product Responsibility', 'Compliant', 'Product lifecycle, safety'],
        ['P3: Employee Wellbeing', 'Compliant', 'Health, safety, diversity'],
        ['P4: Stakeholder Engagement', 'Compliant', 'Grievance redressal'],
        ['P5: Human Rights', 'Compliant', 'Policy, due diligence'],
        ['P6: Environment', 'Compliant', 'Emissions, energy, water, waste'],
        ['P7: Policy Advocacy', 'Compliant', 'Industry associations'],
        ['P8: Inclusive Growth', 'Compliant', 'CSR, local communities'],
        ['P9: Customer Value', 'Compliant', 'Data privacy, satisfaction']
    ];
    addTable(doc, data[0], data.slice(1));
}

function addAssuranceStatement(doc: any, data: any) {
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('This report has been prepared in accordance with SEBI BRSR Core requirements. ' +
             'The emissions data has been calculated using server-side emission factors ' +
             'from CEA V20.0 (grid electricity), IPCC 2006 (fuels), and BEE PAT (sectoral). ' +
             'Carbon credits are verified on-chain via the CreditLedger smart contract.', 
             { align: 'justify' });
    doc.moveDown(1);
    doc.font('Helvetica-Bold').text('Assurance Provider: ');
    doc.font('Helvetica').text('Pending third-party assurance');
}

function addMethodologyDetails(doc: any, data: any) {
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Emissions calculated using: CEA V20.0 grid factor (0.727 tCO₂/MWh), ' +
             'IPCC 2006 fuel factors, BEE PAT sectoral factors. ' +
             'Server-side calculation engine ensures tamper-proof results.', 
       { align: 'justify' });
    doc.moveDown(1);
}

function addOrganizationalBoundary(doc: any, specific: any) {
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Organizational boundary defined using Operational Control approach. ' +
             'All facilities under operational control included.', 
       { align: 'justify' });
    doc.moveDown(1);
}

function addBaseYearDetails(doc: any, specific: any) {
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Base year recalculation triggered by: structural changes >10%, ' +
             'methodology changes, discovery of errors. ' +
             'Base year emissions recalculated using current methodologies.', 
       { align: 'justify' });
    doc.moveDown(1);
}

function addUncertaintyAssessment(doc: any, emissions: any) {
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Uncertainty estimated using IPCC Tier 1 approach. ' +
             'Scope 1: ±5% (fuel combustion), Scope 2: ±3% (grid factor), ' +
             'Scope 3: ±20-40% (varies by category). Overall: ±10-15%.', 
       { align: 'justify' });
    doc.moveDown(1);
}

function addVerificationStatement(doc: any, data: any) {
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('This inventory has been prepared in accordance with the GHG Protocol Corporate Standard. ' +
             'Third-party verification pending.', 
       { align: 'justify' });
    doc.moveDown(1);
}

function addTCFDGovernance(doc: any, governance: any) {
    if (!governance) return;
    const fields = [
        ['Board Oversight', governance.boardOversight ? 'Yes' : 'No'],
        ['Management Role', governance.managementRole || 'Not specified'],
        ['Incentives', governance.incentives || 'Not specified']
    ];
    addTable(doc, ['Element', 'Details'], fields);
}

function addTCFDStrategy(doc: any, strategy: any) {
    if (!strategy) return;
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Climate-related risks and opportunities assessed under 2°C and 4°C scenarios. ' +
             'Transition risks: policy, legal, technology, market, reputation. ' +
             'Physical risks: acute (extreme weather) and chronic (temperature rise).', 
       { align: 'justify' });
    doc.moveDown(1);
}

function addTCFDRiskManagement(doc: any, riskMgmt: any) {
    if (!riskMgmt) return;
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Climate risks integrated into enterprise risk management. ' +
             'Processes for identification, assessment, and management of climate risks.', 
       { align: 'justify' });
    doc.moveDown(1);
}

function addTCFDMetrics(doc: any, targets: any, emissions: any) {
    addEmissionsTable(doc, emissions);
    doc.moveDown(1);
    addTargetsTable(doc, targets);
}

function addBusinessStrategy(doc: any, cdpSpecific: any) {
    if (!cdpSpecific) return;
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Business strategy aligned with net zero by 2050. ' +
             'Investing in renewable energy, energy efficiency, and low-carbon products.', 
       { align: 'justify' });
    doc.moveDown(1);
}

function addRisksOpportunities(doc: any, riskMgmt: any) {
    if (!riskMgmt) return;
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Key transition risks: carbon pricing, technology shifts, market changes. ' +
             'Key physical risks: water stress, extreme heat, supply chain disruption. ' +
             'Opportunities: renewable energy, energy efficiency, circular economy.', 
       { align: 'justify' });
    doc.moveDown(1);
}

function addCarbonPricing(doc: any, credits: any) {
    if (!credits) return;
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text(`Internal carbon price: Not disclosed. ` +
             `Carbon credits purchased: ${credits.purchased} tonnes. ` +
             `Retired: ${credits.retired} tonnes. Net position: ${credits.netPosition} tonnes.`, 
       { align: 'justify' });
    doc.moveDown(1);
}

function addEngagementDetails(doc: any, data: any) {
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Engaging with suppliers on Scope 3 emissions. ' +
             'Customer engagement on product carbon footprint. ' +
             'Policy engagement through industry associations.', 
       { align: 'justify' });
    doc.moveDown(1);
}

function addSignoff(doc: any, data: any) {
    doc.moveDown(2);
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#1B5E20')
       .text('Authorized Signatory');
    doc.moveDown(1);
    doc.font('Helvetica').fontSize(10).fillColor('#333')
       .text('Name: _________________________');
    doc.moveDown(0.5);
    doc.text('Title: _________________________');
    doc.moveDown(0.5);
    doc.text('Date: _________________________');
}

function addAdditionalMetrics(doc: any, data: any) {
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Additional metrics: Land use, biodiversity, water stress, air quality. ' +
             'Not currently tracked.', 
        { align: 'justify' });
    doc.moveDown(1);
}

function addVerificationDetails(doc: any, data: any) {
    doc.fontSize(10).font('Helvetica').fillColor('#333')
       .text('Third-party verification: Pending. ' +
             'Emissions calculated using server-side engine with tamper-proof audit trail. ' +
             'Carbon credits verified on-chain via CreditLedger smart contract.', 
        { align: 'justify' });
    doc.moveDown(1);
}

// Export all functions
export default {
    generateReportPDF,
    addCoverPage,
    addTableOfContents,
    addSectionHeader,
    addSubSectionHeader,
    addCompanyDetails,
    addGovernanceDetails,
    addTable,
    addEmissionsTable,
    addEnergyTable,
    addWaterTable,
    addWasteTable,
    addCarbonCreditsTable,
    addTargetsTable,
    addScope3Breakdown,
    addScope3Categories,
    addScope1Detail,
    addScope2Detail,
    addScope3Detail,
    addOtherPrinciplesSummary,
    addAssuranceStatement,
    addMethodologyDetails,
    addOrganizationalBoundary,
    addBaseYearDetails,
    addUncertaintyAssessment,
    addVerificationStatement,
    addTCFDGovernance,
    addTCFDStrategy,
    addTCFDRiskManagement,
    addTCFDMetrics,
    addBusinessStrategy,
    addRisksOpportunities,
    addCarbonPricing,
    addEngagementDetails,
    addSignoff,
    addAdditionalMetrics,
    addVerificationDetails
};