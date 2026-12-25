const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function seedCompleteBRSR() {
  const client = await pool.connect();
  const orgId = '00000000-0000-0000-0000-000000000001';
  const userId = 'c83408a5-926c-4c45-b9c8-48e1c35d3c20';
  const year = 2024;
  
  try {
    await client.query('BEGIN');
    console.log('Starting complete BRSR seed...');
    
    // ═══════════════════════════════════════
    // SECTION A: GENERAL DISCLOSURES
    // ═══════════════════════════════════════
    
    await client.query(`
      UPDATE brsr_section_a SET
        entity = $1,
        business = $2,
        workforce = $3,
        structure = $4,
        grievance = $5,
        updated_at = NOW()
      WHERE org_id = $6 AND year = $7
    `, [
      JSON.stringify({
        cin: 'U12345MH2020PLC123456',
        name: 'Test Corporation Ltd',
        yearIncorporation: 2020,
        regOfficeAddress: '123 Industrial Area, Phase 1, Mumbai, Maharashtra 400001',
        corpOfficeAddress: '456 Business Park, Andheri East, Mumbai, Maharashtra 400069',
        email: 'POLICY NOT PUBLICLY AVAILABLE',
        telephone: '+91-22-12345678',
        website: 'POLICY NOT PUBLICLY AVAILABLE',
        listedNSE: false,
        listedBSE: true,
        paidUpCapital: '₹10 Cr',
        contactName: 'Rajesh Kumar',
        contactDesignation: 'Chief Sustainability Officer',
        contactTelephone: '+91-22-12345679',
        contactEmail: 'POLICY NOT PUBLICLY AVAILABLE',
        reportingBoundary: 'standalone',
        industry: 'Manufacturing'
      }),
      JSON.stringify({
        activities: [
          { mainActivity: 'Manufacturing', businessActivity: 'Chemical Products', turnoverPct: '65%' },
          { mainActivity: 'Trading', businessActivity: 'Raw Materials', turnoverPct: '25%' },
          { mainActivity: 'Services', businessActivity: 'Technical Consulting', turnoverPct: '10%' }
        ],
        products: [
          { productDescription: 'Specialty Chemicals', nicCode: '20119', turnoverPct: '40%' },
          { productDescription: 'Industrial Solvents', nicCode: '20119', turnoverPct: '25%' },
          { productDescription: 'Catalysts', nicCode: '20119', turnoverPct: '15%' },
          { productDescription: 'Technical Services', nicCode: '71100', turnoverPct: '10%' }
        ],
        nationalPlants: 3,
        nationalOffices: 2,
        internationalPlants: 0,
        internationalOffices: 0,
        nationalLocations: 12,
        internationalLocations: 5,
        exportsPct: '15%',
        customerTypes: 'B2B manufacturers, OEMs, Distributors'
      }),
      JSON.stringify({
        empPermMale: 350,
        empPermFemale: 150,
        empPermOther: 0,
        empOtherMale: 0,
        empOtherFemale: 0,
        empOtherOther: 0,
        workerPermMale: 140,
        workerPermFemale: 60,
        workerPermOther: 0,
        workerOtherMale: 0,
        workerOtherFemale: 0,
        workerOtherOther: 0,
        womenBodTotal: 6,
        womenBodNo: 2,
        womenKmpTotal: 4,
        womenKmpNo: 1,
        womenBoardPct: 33.3,
        turnoverEmpPermanentMale: 8.5,
        turnoverEmpPermanentFemale: 9.2,
        turnoverEmpPermanentTotal: 8.7,
        turnoverWorkPermanentMale: 12.3,
        turnoverWorkPermanentFemale: 11.8,
        turnoverWorkPermanentTotal: 12.1,
        turnoverEmpPrevMale: 7.8,
        turnoverEmpPrevFemale: 8.1,
        turnoverEmpPrevTotal: 7.9,
        turnoverWorkPrevMale: 11.5,
        turnoverWorkPrevFemale: 10.9,
        turnoverWorkPrevTotal: 11.3,
        turnoverEmpPriorMale: 7.2,
        turnoverEmpPriorFemale: 7.5,
        turnoverEmpPriorTotal: 7.3,
        turnoverWorkPriorMale: 10.8,
        turnoverWorkPriorFemale: 10.2,
        turnoverWorkPriorTotal: 10.5
      }),
      JSON.stringify({
        entities: [
          { name: 'Test Corp Subsidiary Pvt Ltd', type: 'Subsidiary', sharesPct: 100, cin: 'U12345MH2021PTC123457', participatesBR: true }
        ],
        material_issues: [
          { issue: 'Climate change and carbon pricing', ro: 'Risk', rationale: 'India CCTS carbon pricing from Oct 2026', approach: 'Renewable energy procurement, energy efficiency', implication: 'Positive - cost savings from RE procurement' },
          { issue: 'Water stress at operational sites', ro: 'Risk', rationale: 'Manufacturing in water-stressed regions', approach: 'ZLD, water recycling, rainwater harvesting', implication: 'Positive - water security, cost savings' },
          { issue: 'Circular economy and waste management', ro: 'Opportunity', rationale: 'Solvent recovery, catalyst regeneration', approach: 'Solvent recovery 85%, catalyst regeneration program', implication: 'Positive - cost savings, revenue from by-products' }
        ],
        csrApplicable: true,
        turnoverRs: '1505000000',
        netWorthRs: '500000000'
      }),
      JSON.stringify({
        rows: [
          { stakeholder: 'Communities', mechanism: 'POLICY NOT PUBLICLY AVAILABLE', fy_filed: 0, fy_pending: 0, fy_remarks: '', py_filed: 0, py_pending: 0, py_remarks: '' },
          { stakeholder: 'Investors (other than shareholders)', mechanism: 'POLICY NOT PUBLICLY AVAILABLE', fy_filed: 2, fy_pending: 0, fy_remarks: '', py_filed: 1, py_pending: 0, py_remarks: '' },
          { stakeholder: 'Shareholders', mechanism: 'POLICY NOT PUBLICLY AVAILABLE', fy_filed: 0, fy_pending: 0, fy_remarks: '', py_filed: 0, py_pending: 0, py_remarks: '' },
          { stakeholder: 'Employees and workers', mechanism: 'POLICY NOT PUBLICLY AVAILABLE', fy_filed: 3, fy_pending: 0, fy_remarks: '', py_filed: 2, py_pending: 0, py_remarks: '' },
          { stakeholder: 'Customers', mechanism: 'POLICY NOT PUBLICLY AVAILABLE', fy_filed: 15, fy_pending: 1, fy_remarks: '1 pending resolution', py_filed: 12, py_pending: 0, py_remarks: '' },
          { stakeholder: 'Value Chain Partners', mechanism: 'POLICY NOT PUBLICLY AVAILABLE', fy_filed: 0, fy_pending: 0, fy_remarks: '', py_filed: 0, py_pending: 0, py_remarks: '' },
          { stakeholder: 'Other (please specify)', mechanism: 'N/A', fy_filed: 0, fy_pending: 0, fy_remarks: '', py_filed: 0, py_pending: 0, py_remarks: '' }
        ]
      }),
      orgId, year
    ]);
    console.log('✓ Section A seeded');
    
    // ═══════════════════════════════════════
    // SECTION B: MANAGEMENT AND PROCESS DISCLOSURES
    // ═══════════════════════════════════════
    
    await client.query(`
      UPDATE brsr_section_b SET
        policy_matrix = $1,
        non_coverage = $2,
        governance = $3,
        updated_at = NOW()
      WHERE org_id = $4 AND year = $5
    `, [
      JSON.stringify({
        p1: { hasPolicy: true, boardApproved: true, weblink: 'POLICY NOT PUBLICLY AVAILABLE', extendsToValueChain: true, standards: 'POLICY NOT PUBLICLY AVAILABLE', commitments: 'Zero corruption incidents by 2025', performance: 'Zero incidents in FY2024' },
        p2: { hasPolicy: true, boardApproved: true, weblink: 'POLICY NOT PUBLICLY AVAILABLE', extendsToValueChain: true, standards: 'POLICY NOT PUBLICLY AVAILABLE', commitments: '100% product safety compliance', performance: 'Zero recalls in FY2024' },
        p3: { hasPolicy: true, boardApproved: true, weblink: 'POLICY NOT PUBLICLY AVAILABLE', extendsToValueChain: true, standards: 'POLICY NOT PUBLICLY AVAILABLE', commitments: 'Living wage for all by 2026', performance: '100% compliance' },
        p4: { hasPolicy: true, boardApproved: true, weblink: 'POLICY NOT PUBLICLY AVAILABLE', extendsToValueChain: true, standards: 'POLICY NOT PUBLICLY AVAILABLE', commitments: 'Quarterly stakeholder engagement', performance: '4 engagements in FY2024' },
        p5: { hasPolicy: true, boardApproved: true, weblink: 'POLICY NOT PUBLICLY AVAILABLE', extendsToValueChain: true, standards: 'POLICY NOT PUBLICLY AVAILABLE', commitments: 'Zero forced/child labour in value chain', performance: 'Zero violations' },
        p6: { hasPolicy: true, boardApproved: true, weblink: 'POLICY NOT PUBLICLY AVAILABLE', extendsToValueChain: true, standards: 'POLICY NOT PUBLICLY AVAILABLE', commitments: 'Net Zero by 2050, Water positive by 2035', performance: '18% renewable energy' },
        p7: { hasPolicy: true, boardApproved: true, weblink: 'POLICY NOT PUBLICLY AVAILABLE', extendsToValueChain: false, standards: 'POLICY NOT PUBLICLY AVAILABLE', commitments: 'Public support for carbon pricing', performance: 'Active in 4 industry coalitions' },
        p8: { hasPolicy: true, boardApproved: true, weblink: 'POLICY NOT PUBLICLY AVAILABLE', extendsToValueChain: true, standards: 'POLICY NOT PUBLICLY AVAILABLE', commitments: '2% CSR spend, 15,000+ beneficiaries', performance: '₹3.2 Cr spent' },
        p9: { hasPolicy: true, boardApproved: true, weblink: 'POLICY NOT PUBLICLY AVAILABLE', extendsToValueChain: true, standards: 'DPDP Act 2023', commitments: '100% data privacy compliance', performance: 'Zero breaches' }
      }),
      JSON.stringify({
        p2: { reason: 'Product Safety policy covers 95% of product portfolio; remaining 5% under review' },
        p8: { reason: 'CSR policy covers 80% of operational sites; new sites being onboarded' }
      }),
      JSON.stringify({
        directorStatement: 'Board ESG Committee reviews sustainability performance quarterly',
        responsibleName: 'Rajesh Kumar',
        responsibleDesignation: 'Chief Sustainability Officer',
        reviewFrequency: { p1: 'Quarterly', p2: 'Quarterly', p3: 'Quarterly', p4: 'Quarterly', p5: 'Quarterly', p6: 'Quarterly', p7: 'Half-yearly', p8: 'Quarterly', p9: 'Quarterly' },
        independentAssessment: true
      }),
      orgId, year
    ]);
    console.log('✓ Section B seeded');
    
    // ═══════════════════════════════════════
    // PRINCIPLES: P1-P9 + P6 (Environment)
    // Using FLAT field names matching buildPrinciples() in brsrPdfAdapter.js
    // ═══════════════════════════════════════
    
    const principlesData = {
      p1: {
        // P1 fields expected by buildPrinciples()
        antiCorruptionPolicy: 'Business Ethics & Anti-Corruption Policy',
        accountsPayableDays: 45,
        // Section B fields (policyMatrix, nonCoverage, governance)
        hasPolicy: true,
        boardApproved: true,
        weblink: 'POLICY NOT PUBLICLY AVAILABLE',
        extendsToValueChain: true,
        standards: 'POLICY NOT PUBLICLY AVAILABLE',
        commitments: 'Zero corruption incidents by 2025',
        performance: 'Zero incidents in FY2024',
        directorStatement: 'Board ESG Committee reviews sustainability performance quarterly',
        responsibleName: 'Rajesh Kumar',
        responsibleDesignation: 'Chief Sustainability Officer',
        reviewFrequency: { p1: 'Quarterly', p2: 'Quarterly', p3: 'Quarterly', p4: 'Quarterly', p5: 'Quarterly', p6: 'Quarterly', p7: 'Half-yearly', p8: 'Quarterly', p9: 'Quarterly' },
        independentAssessment: true,
        extendsToValueChain: true,
        standards: 'POLICY NOT PUBLICLY AVAILABLE',
        commitments: 'Zero corruption incidents by 2025',
        performance: 'Zero incidents in FY2024',
        directorStatement: 'Board ESG Committee reviews sustainability performance quarterly',
        responsibleName: 'Rajesh Kumar',
        responsibleDesignation: 'Chief Sustainability Officer',
        reviewFrequency: 'Quarterly',
        independentAssessment: true,
        no_reason_not_material: false,
        no_reason_not_ready: false,
        no_reason_no_resources: false,
        no_reason_planned_next: false,
        no_reason_other: false
      },
      p2: {
        sustainableSourcing: '100% Tier 1 suppliers assessed on sustainability criteria; EPR registration completed for packaging',
        eprApplicable: true,
        hasPolicy: true,
        boardApproved: true,
        weblink: 'POLICY NOT PUBLICLY AVAILABLE',
        extendsToValueChain: true,
        standards: 'POLICY NOT PUBLICLY AVAILABLE',
        commitments: '100% product safety compliance',
        performance: 'Zero recalls in FY2024',
        directorStatement: 'Board ESG Committee reviews sustainability performance quarterly',
        responsibleName: 'Rajesh Kumar',
        responsibleDesignation: 'Chief Sustainability Officer',
        reviewFrequency: { p1: 'Quarterly', p2: 'Quarterly', p3: 'Quarterly', p4: 'Quarterly', p5: 'Quarterly', p6: 'Quarterly', p7: 'Half-yearly', p8: 'Quarterly', p9: 'Quarterly' },
        independentAssessment: true,
        extendsToValueChain: true,
        standards: 'POLICY NOT PUBLICLY AVAILABLE',
        commitments: '100% product safety compliance',
        performance: 'Zero recalls in FY2024',
        directorStatement: 'Board ESG Committee reviews sustainability performance quarterly',
        responsibleName: 'Rajesh Kumar',
        responsibleDesignation: 'Chief Sustainability Officer',
        reviewFrequency: 'Quarterly',
        independentAssessment: true,
        no_reason_not_material: false,
        no_reason_not_ready: false,
        no_reason_no_resources: false,
        no_reason_planned_next: false,
        no_reason_other: false
      },
      p3: {
        ohsSystem: 'OHS management system across all sites',
        ltifrEmployees: 0.0,
        ltifrWorkers: 0.0,
        fatalitiesEmployees: 0,
        fatalitiesWorkers: 0,
        wellbeingSpendPct: 2.5,
        workplaceAccessible: true,
        equalOpportunityPolicy: 'Equal Opportunity & Non-Discrimination Policy; 30% women in leadership by 2027 target',
        lifeInsuranceEmployees: true,
        lifeInsuranceWorkers: true,
        assessmentHealthSafetyPct: 100,
        assessmentWorkingCondsPct: 100,
        hasPolicy: true,
        boardApproved: true,
        weblink: 'POLICY NOT PUBLICLY AVAILABLE',
        extendsToValueChain: true,
        standards: 'POLICY NOT PUBLICLY AVAILABLE',
        commitments: 'Living wage for all by 2026',
        performance: '100% compliance',
        directorStatement: 'Board ESG Committee reviews sustainability performance quarterly',
        responsibleName: 'Rajesh Kumar',
        responsibleDesignation: 'Chief Sustainability Officer',
        reviewFrequency: { p1: 'Quarterly', p2: 'Quarterly', p3: 'Quarterly', p4: 'Quarterly', p5: 'Quarterly', p6: 'Quarterly', p7: 'Half-yearly', p8: 'Quarterly', p9: 'Quarterly' },
        independentAssessment: true,
        extendsToValueChain: true,
        standards: 'POLICY NOT PUBLICLY AVAILABLE',
        commitments: 'Living wage for all by 2026',
        performance: '100% compliance',
        directorStatement: 'Board ESG Committee reviews sustainability performance quarterly',
        responsibleName: 'Rajesh Kumar',
        responsibleDesignation: 'Chief Sustainability Officer',
        reviewFrequency: 'Quarterly',
        independentAssessment: true,
        no_reason_not_material: false,
        no_reason_not_ready: false,
        no_reason_no_resources: false,
        no_reason_planned_next: false,
        no_reason_other: false
      },
      p4: {
        stakeholderProcess: 'Structured quarterly engagement via surveys, town halls, advisory panels; grievance redressal within 15 days average',
        hasPolicy: true,
        boardApproved: true,
        weblink: 'POLICY NOT PUBLICLY AVAILABLE',
        extendsToValueChain: true,
        standards: 'AA1000SES',
        commitments: 'Quarterly stakeholder engagement',
        performance: '4 engagements in FY2024',
        directorStatement: 'Board ESG Committee reviews sustainability performance quarterly',
        responsibleName: 'Rajesh Kumar',
        responsibleDesignation: 'Chief Sustainability Officer',
        reviewFrequency: { p1: 'Quarterly', p2: 'Quarterly', p3: 'Quarterly', p4: 'Quarterly', p5: 'Quarterly', p6: 'Quarterly', p7: 'Half-yearly', p8: 'Quarterly', p9: 'Quarterly' },
        independentAssessment: true,
        extendsToValueChain: true,
        standards: 'AA1000SES',
        commitments: 'Quarterly stakeholder engagement',
        performance: '4 engagements in FY2024',
        directorStatement: 'Board ESG Committee reviews sustainability performance quarterly',
        responsibleName: 'Rajesh Kumar',
        responsibleDesignation: 'Chief Sustainability Officer',
        reviewFrequency: 'Quarterly',
        independentAssessment: true,
        no_reason_not_material: false,
        no_reason_not_ready: false,
        no_reason_no_resources: false,
        no_reason_planned_next: false,
        no_reason_other: false
      },
      p5: {
        femaleWagesPct: 95,
        hrFocalPoint: 'Head of HR designated as Human Rights focal point',
        poshTotalComplaints: 0,
        poshPct: 0,
        poshUpheld: 0,
        hrInContracts: true,
        assessChildLabourPct: 100,
        assessSexHarassPct: 100,
        hasPolicy: true,
        boardApproved: true,
        weblink: 'POLICY NOT PUBLICLY AVAILABLE',
        extendsToValueChain: true,
        standards: 'UNGPs',
        commitments: 'Zero forced/child labour in value chain',
        performance: 'Zero violations',
        directorStatement: 'Board ESG Committee reviews sustainability performance quarterly',
        responsibleName: 'Rajesh Kumar',
        responsibleDesignation: 'Chief Sustainability Officer',
        reviewFrequency: { p1: 'Quarterly', p2: 'Quarterly', p3: 'Quarterly', p4: 'Quarterly', p5: 'Quarterly', p6: 'Quarterly', p7: 'Half-yearly', p8: 'Quarterly', p9: 'Quarterly' },
        independentAssessment: true,
        extendsToValueChain: true,
        standards: 'UNGPs',
        commitments: 'Zero forced/child labour in value chain',
        performance: 'Zero violations',
        directorStatement: 'Board ESG Committee reviews sustainability performance quarterly',
        responsibleName: 'Rajesh Kumar',
        responsibleDesignation: 'Chief Sustainability Officer',
        reviewFrequency: 'Quarterly',
        independentAssessment: true,
        no_reason_not_material: false,
        no_reason_not_ready: false,
        no_reason_no_resources: false,
        no_reason_planned_next: false,
        no_reason_other: false
      },
      p6: {
        patScheme: 'PAT Cycle VII participant; energy savings target 15,000 MTOE',
        ghgReductionProject: 'Solar rooftop 2 MW, waste heat recovery, VFD installation',
        envCompliance: 'Zero environmental non-compliance in FY2024; all consents valid',
        wasteMgmtPractices: 'ZLD at Plant 1; solvent recovery 85%; catalyst regeneration; co-processing with cement plant',
        hasPolicy: true,
        boardApproved: true,
        weblink: 'POLICY NOT PUBLICLY AVAILABLE',
        extendsToValueChain: true,
        standards: 'POLICY NOT PUBLICLY AVAILABLE',
        commitments: 'Net Zero by 2050, Water positive by 2035',
        performance: '18% renewable energy',
        directorStatement: 'Board ESG Committee reviews sustainability performance quarterly',
        responsibleName: 'Rajesh Kumar',
        responsibleDesignation: 'Chief Sustainability Officer',
        reviewFrequency: { p1: 'Quarterly', p2: 'Quarterly', p3: 'Quarterly', p4: 'Quarterly', p5: 'Quarterly', p6: 'Quarterly', p7: 'Half-yearly', p8: 'Quarterly', p9: 'Quarterly' },
        independentAssessment: true,
        extendsToValueChain: true,
        standards: 'POLICY NOT PUBLICLY AVAILABLE',
        commitments: 'Net Zero by 2050, Water positive by 2035',
        performance: '18% renewable energy',
        directorStatement: 'Board ESG Committee reviews sustainability performance quarterly',
        responsibleName: 'Rajesh Kumar',
        responsibleDesignation: 'Chief Sustainability Officer',
        reviewFrequency: 'Quarterly',
        independentAssessment: true,
        no_reason_not_material: false,
        no_reason_not_ready: false,
        no_reason_no_resources: false,
        no_reason_planned_next: false,
        no_reason_other: false
      },
      p7: {
        tradeAffiliations: 'ICCA, CII, FICCI, GCCI, NICDC',
        hasPolicy: true,
        boardApproved: true,
        weblink: 'POLICY NOT PUBLICLY AVAILABLE',
        extendsToValueChain: false,
        standards: 'ICCA Charter',
        commitments: 'Public support for carbon pricing',
        performance: 'Active in 4 industry coalitions',
        directorStatement: 'Board ESG Committee reviews sustainability performance quarterly',
        responsibleName: 'Rajesh Kumar',
        responsibleDesignation: 'Chief Sustainability Officer',
        reviewFrequency: { p1: 'Quarterly', p2: 'Quarterly', p3: 'Quarterly', p4: 'Quarterly', p5: 'Quarterly', p6: 'Quarterly', p7: 'Half-yearly', p8: 'Quarterly', p9: 'Quarterly' },
        independentAssessment: true,
        extendsToValueChain: false,
        standards: 'ICCA Charter',
        commitments: 'Public support for carbon pricing',
        performance: 'Active in 4 industry coalitions',
        directorStatement: 'Board ESG Committee reviews sustainability performance quarterly',
        responsibleName: 'Rajesh Kumar',
        responsibleDesignation: 'Chief Sustainability Officer',
        reviewFrequency: 'Half-yearly',
        independentAssessment: true,
        no_reason_not_material: false,
        no_reason_not_ready: false,
        no_reason_no_resources: false,
        no_reason_planned_next: false,
        no_reason_other: false
      },
      p8: {
        msmeSourcingPct: 35,
        localSourcingPct: 60,
        csrBeneficiaries: '15,000+ across 5 states (Education, Healthcare, Environment, Rural Development)',
        hasPolicy: true,
        boardApproved: true,
        weblink: 'POLICY NOT PUBLICLY AVAILABLE',
        extendsToValueChain: true,
        standards: 'Companies Act 2013',
        commitments: '2% CSR spend, 15,000+ beneficiaries',
        performance: '₹3.2 Cr spent',
        directorStatement: 'Board ESG Committee reviews sustainability performance quarterly',
        responsibleName: 'Rajesh Kumar',
        responsibleDesignation: 'Chief Sustainability Officer',
        reviewFrequency: { p1: 'Quarterly', p2: 'Quarterly', p3: 'Quarterly', p4: 'Quarterly', p5: 'Quarterly', p6: 'Quarterly', p7: 'Half-yearly', p8: 'Quarterly', p9: 'Quarterly' },
        independentAssessment: true,
        extendsToValueChain: true,
        standards: 'Companies Act 2013',
        commitments: '2% CSR spend, 15,000+ beneficiaries',
        performance: '₹3.2 Cr spent',
        directorStatement: 'Board ESG Committee reviews sustainability performance quarterly',
        responsibleName: 'Rajesh Kumar',
        responsibleDesignation: 'Chief Sustainability Officer',
        reviewFrequency: 'Quarterly',
        independentAssessment: true,
        no_reason_not_material: false,
        no_reason_not_ready: false,
        no_reason_no_resources: false,
        no_reason_planned_next: false,
        no_reason_other: false
      },
      p9: {
        dataBreaches: 0,
        piiBreachesPct: 0,
        cyberSecurityPolicy: 'DPDP Act 2023 compliant; DPO appointed',
        hasPolicy: true,
        boardApproved: true,
        weblink: 'POLICY NOT PUBLICLY AVAILABLE',
        extendsToValueChain: true,
        standards: 'POLICY NOT PUBLICLY AVAILABLE',
        commitments: '100% data privacy compliance',
        performance: 'Zero breaches',
        directorStatement: 'Board ESG Committee reviews sustainability performance quarterly',
        responsibleName: 'Rajesh Kumar',
        responsibleDesignation: 'Chief Sustainability Officer',
        reviewFrequency: { p1: 'Quarterly', p2: 'Quarterly', p3: 'Quarterly', p4: 'Quarterly', p5: 'Quarterly', p6: 'Quarterly', p7: 'Half-yearly', p8: 'Quarterly', p9: 'Quarterly' },
        independentAssessment: true,
        extendsToValueChain: true,
        standards: 'DPDP Act 2023',
        commitments: '100% data privacy compliance',
        performance: 'Zero breaches',
        directorStatement: 'Board ESG Committee reviews sustainability performance quarterly',
        responsibleName: 'Rajesh Kumar',
        responsibleDesignation: 'Chief Sustainability Officer',
        reviewFrequency: 'Quarterly',
        independentAssessment: true,
        no_reason_not_material: false,
        no_reason_not_ready: false,
        no_reason_no_resources: false,
        no_reason_planned_next: false,
        no_reason_other: false
      }
    };
    
    for (const [pid, data] of Object.entries(principlesData)) {
      await client.query(`
        UPDATE brsr_principles SET
          data = $1,
          updated_at = NOW()
        WHERE org_id = $2 AND year = $3 AND principle_id = $4
      `, [JSON.stringify(data), orgId, year, pid]);
    }
    console.log('✓ All Principles seeded');
    
    // ═══════════════════════════════════════
    // SECTION C - P6 ENVIRONMENTAL DATA
    // ═══════════════════════════════════════
    
    await client.query(`
      UPDATE brsr_environmental SET
        energy = $1,
        water = $2,
        waste = $3,
        updated_at = NOW()
      WHERE user_id = $4 AND year = $5
    `, [
      JSON.stringify({
        total_gj: 125000,
        renewable_gj: 22500,
        non_renewable_gj: 102500,
        prev_total_gj: 130000,
        renew_electricity_gj: 15000,
        renew_fuel_gj: 7500,
        nonrenew_electricity_gj: 85000,
        nonrenew_fuel_gj: 17500,
        pat_scheme: 'PAT Cycle VII participant; energy savings target 15,000 MTOE',
        ghg_reduction_project: 'Solar rooftop 2 MW, waste heat recovery, VFD installation',
        env_compliance: 'Zero environmental non-compliance in FY2024; all consents valid',
        waste_mgmt_practices: 'ZLD at Plant 1; solvent recovery 85%; catalyst regeneration; co-processing with cement plant'
      }),
      JSON.stringify({
        total_gj: 125000,
        renewable_gj: 22500,
        non_renewable_gj: 102500,
        prev_total_gj: 130000,
        withdraw_kl: 85000,
        consumption_kl: 72000,
        discharge_kl: 13000,
        recycled_kl: 30000,
        water_intensity_kl_per_cr: 478,
        surface_kl: 25000,
        ground_kl: 30000,
        municipal_kl: 20000,
        recycled_kl: 10000,
        prev_withdrawal_kl: 90000
      }),
      JSON.stringify({
        total_kg: 1250000,
        plastic_kg: 450000,
        ewaste_kg: 12000,
        biomedical_kg: 5000,
        construction_kg: 180000,
        battery_kg: 8000,
        radioactive_kg: 0,
        hazardous_kg: 180000,
        non_hazardous_kg: 1070000,
        waste_intensity_kg_per_cr: 8305,
        recycled_kg: 850000,
        composted_kg: 200000
      }),
      userId, year
    ]);
    console.log('✓ Section C (P6 Environmental) seeded');
    
    await client.query('COMMIT');
    console.log('\n✓ Complete BRSR data seeded successfully!');
    
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('Error:', e.message);
    console.error(e.stack);
  } finally {
    client.release();
    await pool.end();
  }
}

seedCompleteBRSR();