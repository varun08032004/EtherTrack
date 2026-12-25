const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

async function seedBRSR() {
  const client = await pool.connect();
  const orgId = '00000000-0000-0000-0000-000000000001';
  const userId = 'c83408a5-926c-4c45-b9c8-48e1c35d3c20';
  const year = 2024;
  
  try {
    await client.query('BEGIN');
    
    // Update BRSR Section A with proper data matching adapter expectations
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
        email: 'sustainability@testcorp.example',
        telephone: '+91-22-12345678',
        website: 'www.testcorp.example',
        listedNSE: false,
        listedBSE: true,
        paidUpCapital: '₹10 Cr',
        contactName: 'Rajesh Kumar',
        contactDesignation: 'Chief Sustainability Officer',
        contactTelephone: '+91-22-12345679',
        contactEmail: 'rajesh.kumar@testcorp.example',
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
        womenBoardPct: 33.3
      }),
      JSON.stringify({
        entities: [
          { name: 'Test Corp Subsidiary Pvt Ltd', type: 'Subsidiary', sharesPct: 100, cin: 'U12345MH2021PTC123457', participatesBR: true }
        ]
      }),
      JSON.stringify({
        investorGrievancesReceived: 2,
        investorGrievancesResolved: 2,
        customerComplaintsReceived: 15,
        customerComplaintsResolved: 14,
        employeeGrievancesReceived: 3,
        employeeGrievancesResolved: 3
      }),
      orgId, year
    ]);
    console.log('✓ BRSR Section A updated');
    
    // Update BRSR Section B
    await client.query(`
      UPDATE brsr_section_b SET
        policy_matrix = $1,
        non_coverage = $2,
        governance = $3,
        updated_at = NOW()
      WHERE org_id = $4 AND year = $5
    `, [
      JSON.stringify({
        p1: { hasPolicy: true, boardApproved: true, weblink: 'POLICY NOT PUBLICLY AVAILABLE', hasPolicy: true, extendsToValueChain: true, standards: 'ISO 37001', commitments: 'Zero corruption incidents by 2025', performance: 'Zero incidents in FY2024' },
        p2: { hasPolicy: true, boardApproved: true, weblink: 'POLICY NOT PUBLICLY AVAILABLE', hasPolicy: true, extendsToValueChain: true, standards: 'ISO 9001, ISO 14001', commitments: '100% product safety compliance', performance: 'Zero recalls in FY2024' },
        p3: { hasPolicy: true, boardApproved: true, weblink: 'POLICY NOT PUBLICLY AVAILABLE', hasPolicy: true, extendsToValueChain: true, standards: 'UNGPs, ISO 45001', commitments: 'Living wage for all by 2026', performance: '100% compliance' },
        p4: { hasPolicy: true, boardApproved: true, weblink: 'POLICY NOT PUBLICLY AVAILABLE', hasPolicy: true, extendsToValueChain: true, standards: 'AA1000SES', commitments: 'Quarterly stakeholder engagement', performance: '4 engagements in FY2024' },
        p5: { hasPolicy: true, boardApproved: true, weblink: 'POLICY NOT PUBLICLY AVAILABLE', hasPolicy: true, extendsToValueChain: true, standards: 'UNGPs', commitments: 'Zero forced/child labour in value chain', performance: 'Zero violations' },
        p6: { hasPolicy: true, boardApproved: true, weblink: 'POLICY NOT PUBLICLY AVAILABLE', hasPolicy: true, extendsToValueChain: true, standards: 'ISO 14001', commitments: 'Net Zero by 2050, Water positive by 2035', performance: '18% renewable energy' },
        p7: { hasPolicy: true, boardApproved: true, weblink: 'POLICY NOT PUBLICLY AVAILABLE', hasPolicy: true, extendsToValueChain: false, standards: 'ICCA Charter', commitments: 'Public support for carbon pricing', performance: 'Active in 4 industry coalitions' },
        p8: { hasPolicy: true, boardApproved: true, weblink: 'POLICY NOT PUBLICLY AVAILABLE', hasPolicy: true, extendsToValueChain: true, standards: 'Companies Act 2013', commitments: '2% CSR spend, 15,000+ beneficiaries', performance: '₹3.2 Cr spent' },
        p9: { hasPolicy: true, boardApproved: true, weblink: 'POLICY NOT PUBLICLY AVAILABLE', hasPolicy: true, extendsToValueChain: true, standards: 'DPDP Act 2023', commitments: '100% data privacy compliance', performance: 'Zero breaches' }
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
    console.log('✓ BRSR Section B updated');
    
    // Update BRSR Principles with data matching buildPrinciples expectations
    const principlesData = {
      p1: {
        antiCorruptionPolicy: 'Business Ethics & Anti-Corruption Policy aligned with ISO 37001',
        accountsPayableDays: 45
      },
      p2: {
        sustainableSourcing: '100% Tier 1 suppliers assessed on sustainability criteria; EPR registration completed for packaging',
        eprApplicable: true
      },
      p3: {
        ohsSystem: 'ISO 45001 certified OHS management system across all sites',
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
        assessmentWorkingCondsPct: 100
      },
      p4: {
        stakeholderProcess: 'Structured quarterly engagement via surveys, town halls, advisory panels; grievance redressal within 15 days average'
      },
      p5: {
        femaleWagesPct: 95,
        hrFocalPoint: 'Head of HR designated as Human Rights focal point',
        poshTotalComplaints: 0,
        poshPct: 0,
        poshUpheld: 0,
        hrInContracts: true,
        assessChildLabourPct: 100,
        assessSexHarassPct: 100
      },
      p6: {
        patScheme: 'PAT Cycle VII participant; energy savings target 15,000 MTOE',
        ghgReductionProject: 'Solar rooftop 2 MW, waste heat recovery, VFD installation',
        envCompliance: 'Zero environmental non-compliance in FY2024; all consents valid',
        wasteMgmtPractices: 'ZLD at Plant 1; solvent recovery 85%; catalyst regeneration; co-processing with cement plant'
      },
      p7: {
        tradeAffiliations: 'ICCA, CII, FICCI, GCCI, NICDC'
      },
      p8: {
        msmeSourcingPct: 35,
        localSourcingPct: 60,
        csrBeneficiaries: '15,000+ across 5 states (Education, Healthcare, Environment, Rural Development)'
      },
      p9: {
        dataBreaches: 0,
        piiBreachesPct: 0,
        cyberSecurityPolicy: 'ISO 27001 certified ISMS; DPDP Act 2023 compliant; DPO appointed'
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
    console.log('✓ BRSR Principles updated');
    
    // Update BRSR Environmental (P6 data) - matching adapter expectations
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
        prev_total_gj: 130000
      }),
      JSON.stringify({
        withdrawal_kl: 85000,
        consumption_kl: 72000,
        discharge_kl: 13000,
        recycled_kl: 30000,
        water_intensity_kl_per_cr: 478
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
        waste_intensity_kg_per_cr: 8305
      }),
      userId, year
    ]);
    console.log('✓ BRSR Environmental updated');
    
    await client.query('COMMIT');
    console.log('\n✓ All BRSR data seeded successfully!');
    
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('Error:', e.message);
    console.error(e.stack);
  } finally {
    client.release();
    await pool.end();
  }
}

seedBRSR();