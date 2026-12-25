const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

async function seedTestData() {
  console.log('Starting seedTestData...');
  const client = await pool.connect();
  console.log('Connected to database');
  try {
    const orgId = '00000000-0000-0000-0000-000000000001';
    const userId = 'c83408a5-926c-4c45-b9c8-48e1c35d3c20';
    const year = 2024;
    
    console.log('Seeding test data...');
    
    await client.query('BEGIN');
    
    // 1. Create emission profile
    await client.query(`
      INSERT INTO emission_profiles 
      (user_id, company_name, company_cin, company_gstin, company_pan, company_type, industry, revenue_cr, employees, base_year, net_zero_year, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW())
      ON CONFLICT (user_id) DO UPDATE SET
        company_name = EXCLUDED.company_name,
        company_cin = EXCLUDED.company_cin,
        company_gstin = EXCLUDED.company_gstin,
        company_pan = EXCLUDED.company_pan,
        company_type = EXCLUDED.company_type,
        industry = EXCLUDED.industry,
        revenue_cr = EXCLUDED.revenue_cr,
        employees = EXCLUDED.employees,
        base_year = EXCLUDED.base_year,
        net_zero_year = EXCLUDED.net_zero_year,
        updated_at = NOW()
    `, [
      userId,
      'Test Corporation Ltd',
      'U12345MH2020PLC123456',
      '27AAACT1234A1Z5',
      'AAACT1234A',
      'Private Limited',
      'Manufacturing',
      150.5,
      500,
      2020,
      2050
    ]);
    console.log('Emission profile created');
    
    // 2. Create BRSR Section A
    await client.query(`
      INSERT INTO brsr_section_a
      (org_id, year, entity, business, workforce, structure, grievance, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW())
      ON CONFLICT (org_id, year) DO UPDATE SET
        entity = EXCLUDED.entity,
        business = EXCLUDED.business,
        workforce = EXCLUDED.workforce,
        structure = EXCLUDED.structure,
        grievance = EXCLUDED.grievance,
        updated_at = NOW()
    `, [
      orgId,
      year,
      JSON.stringify({
        cin: 'U12345MH2020PLC123456',
        name: 'Test Corporation Ltd',
        regOffice: 'Mumbai, Maharashtra',
        corpOffice: 'Mumbai, Maharashtra',
        email: 'contact@testcorp.example',
        telephone: '022-12345678',
        website: 'www.testcorp.example',
        listedNSE: true,
        listedBSE: false,
        paidUpCapital: 100000000,
        contactName: 'John Doe',
        contactDesignation: 'Director',
        contactTelephone: '022-12345678',
        contactEmail: 'john.doe@testcorp.example',
        reportingBoundary: 'consolidated',
        yearIncorporation: 2020,
        industry: 'Manufacturing'
      }),
      JSON.stringify({
        activities: [
          { mainActivity: 'Manufacturing', businessActivity: 'Chemical Products', turnoverPct: 80 },
          { mainActivity: 'Trading', businessActivity: 'Chemical Distribution', turnoverPct: 20 }
        ],
        products: [
          { productDescription: 'Specialty Chemicals', nicCode: '20119', turnoverPct: 60 },
          { productDescription: 'Industrial Solvents', nicCode: '20119', turnoverPct: 40 }
        ]
      }),
      JSON.stringify({
        empPermMale: 250,
        empPermFemale: 150,
        empPermOther: 0,
        empOtherMale: 50,
        empOtherFemale: 30,
        empOtherOther: 0,
        workerPermMale: 100,
        workerPermFemale: 50,
        workerPermOther: 0,
        workerOtherMale: 20,
        workerOtherFemale: 10,
        workerOtherOther: 0,
        womenBodTotal: 8,
        womenBodNo: 2,
        womenBoardPct: 25,
        womenKmpTotal: 5,
        womenKmpNo: 1,
        womenKmpPct: 20
      }),
      JSON.stringify({
        entities: [
          { name: 'Test Corp Subsidiary 1', type: 'Subsidiary', sharesPct: 100, participatesBR: true },
          { name: 'Test Corp JV', type: 'Joint Venture', sharesPct: 51, participatesBR: false }
        ],
        csrApplicable: true,
        turnoverRs: 1500000000,
        netWorthRs: 500000000
      }),
      JSON.stringify({
        rows: [
          { stakeholder: 'Employees', pending: 0, resolved: 5, total: 5 },
          { stakeholder: 'Customers', pending: 2, resolved: 48, total: 50 },
          { stakeholder: 'Shareholders', pending: 0, resolved: 3, total: 3 }
        ]
      }),
      year
    ]);
    console.log('BRSR Section A created');
    
    // BRSR Section B
    await client.query(`
      INSERT INTO brsr_section_b
      (org_id, year, policy_matrix, non_coverage, governance, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
      ON CONFLICT (org_id, year) DO UPDATE SET
        policy_matrix = EXCLUDED.policy_matrix,
        non_coverage = EXCLUDED.non_coverage,
        governance = EXCLUDED.governance,
        updated_at = NOW()
    `, [
      orgId,
      year,
      JSON.stringify({
        p1: { hasPolicy: true, boardApproved: true, hasPolicy: true, extendsToValueChain: true, weblink: 'https://testcorp.com/policy', standards: ['ISO 14001'], commitments: 'Net zero by 2050', performance: 'On track' },
        p2: { hasPolicy: true, boardApproved: true, hasPolicy: true, extendsToValueChain: true, weblink: 'https://testcorp.com/policy', standards: ['ISO 14001'], commitments: 'Reduce waste', performance: 'On track' },
        p3: { hasPolicy: true, boardApproved: true, hasPolicy: true, extendsToValueChain: true, weblink: 'https://testcorp.com/policy', standards: ['ISO 45001'], commitments: 'Zero accidents', performance: 'On track' },
        p4: { hasPolicy: true, boardApproved: true, hasPolicy: true, extendsToValueChain: true, weblink: 'https://testcorp.com/policy', standards: ['ISO 26000'], commitments: 'Stakeholder engagement', performance: 'On track' },
        p5: { hasPolicy: true, boardApproved: true, hasPolicy: true, extendsToValueChain: true, weblink: 'https://testcorp.com/policy', standards: ['UN Guiding Principles'], commitments: 'Human rights', performance: 'On track' },
        p6: { hasPolicy: true, boardApproved: true, hasPolicy: true, extendsToValueChain: true, weblink: 'https://testcorp.com/policy', standards: ['ISO 14001'], commitments: 'Net zero', performance: 'On track' },
        p7: { hasPolicy: true, boardApproved: true, hasPolicy: true, extendsToValueChain: true, weblink: 'https://testcorp.com/policy', standards: ['ISO 14001'], commitments: 'Policy advocacy', performance: 'On track' },
        p8: { hasPolicy: true, boardApproved: true, hasPolicy: true, extendsToValueChain: true, weblink: 'https://testcorp.com/policy', standards: ['ISO 26000'], commitments: 'Inclusive growth', performance: 'On track' },
        p9: { hasPolicy: true, boardApproved: true, hasPolicy: true, extendsToValueChain: true, weblink: 'https://testcorp.com/policy', standards: ['ISO 27001'], commitments: 'Data privacy', performance: 'On track' }
      }),
      JSON.stringify({
        p1: { reason: 'not_material' },
        p2: { reason: 'not_material' },
        p3: { reason: 'not_material' },
        p4: { reason: 'not_material' },
        p5: { reason: 'not_material' },
        p6: { reason: 'not_material' },
        p7: { reason: 'not_material' },
        p7: { reason: 'not_material' },
        p8: { reason: 'not_material' },
        p9: { reason: 'not_material' }
      }),
      JSON.stringify({
        directorStatement: 'We are committed to sustainable development and transparent reporting.',
        responsibleName: 'John Doe',
        responsibleDesignation: 'Director - Sustainability',
        reviewFrequency: [1, 2, 3, 4].map(() => 4),
        independentAssessment: true
      }),
      year
    ]);
    console.log('BRSR Section B created');
    
    // BRSR Environmental (user-scoped)
    await client.query(`
      INSERT INTO brsr_environmental
      (user_id, year, energy, water, waste, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
      ON CONFLICT (user_id, year) DO UPDATE SET
        energy = EXCLUDED.energy,
        water = EXCLUDED.water,
        waste = EXCLUDED.waste,
        updated_at = NOW()
    `, [
      userId,
      year,
      JSON.stringify({
        totalConsumption: 500000,
        renewableConsumption: 50000,
        renewablePercentage: 10,
        gridElectricity: 4000000,
        fuelConsumption: { diesel: 50000, petrol: 10000, naturalGas: 200000 },
        intensity: 2.5
      }),
      JSON.stringify({
        withdrawal: 100000,
        consumption: 80000,
        recycled: 20000,
        intensity: 0.5
      }),
      JSON.stringify({
        totalGenerated: 5000,
        hazardous: 1000,
        nonHazardous: 4000,
        recycled: 3000,
        landfilled: 1500,
        composted: 500,
        intensity: 0.1
      }),
      year
    ]);
    console.log('BRSR Environmental created');
    
    // BRSR Principles
    const principles = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9'];
    for (const pid of principles) {
      const data = getPrincipleData(pid);
      await client.query(`
        INSERT INTO brsr_principles (org_id, year, principle_id, data, created_at, updated_at)
        VALUES ($1, $2, $3, $4, NOW(), NOW())
        ON CONFLICT (org_id, year, principle_id) DO UPDATE SET
          data = EXCLUDED.data,
          updated_at = NOW()
      `, [orgId, year, pid, JSON.stringify(data)]);
    }
    console.log('BRSR Principles created');
    
    // 4. Create emission activities for the user (individual scope)
    const activities = [
      { date: '2024-01-15', activity: 'Electricity India Location (kWh)', quantity: 100000, unit: 'kWh', scope: 2, category: 'Purchased Electricity Location-based', factor: 0.000727, co2e: 72.7, source: 'Meter reading', notes: 'January electricity bill', verified: true, logged_at: '2024-01-20' },
      { date: '2024-02-15', activity: 'Electricity India Location (kWh)', quantity: 95000, unit: 'kWh', scope: 2, category: 'Purchased Electricity Location-based', factor: 0.000727, co2e: 69.065, source: 'Meter reading', notes: 'February electricity bill', verified: true, logged_at: '2024-02-20' },
      { date: '2024-03-15', activity: 'Electricity India Location (kWh)', quantity: 110000, unit: 'kWh', scope: 2, category: 'Purchased Electricity Location-based', factor: 0.000727, co2e: 79.97, source: 'Meter reading', notes: 'March electricity bill', verified: true, logged_at: '2024-03-20' },
      { date: '2024-01-20', activity: 'Diesel (L)', quantity: 5000, unit: 'L', scope: 1, category: 'Stationary Combustion', factor: 2.68, co2e: 13.4, source: 'Fuel invoice', notes: 'DG set fuel', verified: true, logged_at: '2024-01-25' },
      { date: '2024-02-20', activity: 'Diesel (L)', quantity: 3000, unit: 'L', scope: 1, category: 'Stationary Combustion', factor: 2.68, co2e: 8.04, source: 'Fuel invoice', notes: 'DG set fuel', verified: true, logged_at: '2024-02-25' },
      { date: '2024-03-20', activity: 'Diesel (L)', quantity: 4000, unit: 'L', scope: 1, category: 'Stationary Combustion', factor: 2.68, co2e: 10.72, source: 'Fuel invoice', notes: 'DG set fuel', verified: true, logged_at: '2024-03-25' },
      { date: '2024-01-10', activity: 'Natural Gas (m3)', quantity: 50000, unit: 'm3', scope: 1, category: 'Stationary Combustion', factor: 2.02, co2e: 101, source: 'Gas meter', notes: 'Boiler fuel', verified: true, logged_at: '2024-01-15' },
      { date: '2024-02-10', activity: 'Natural Gas (m3)', quantity: 45000, unit: 'm3', scope: 1, category: 'Stationary Combustion', factor: 2.02, co2e: 90.9, source: 'Gas meter', notes: 'Boiler fuel', verified: true, logged_at: '2024-02-15' },
      { date: '2024-03-10', activity: 'Natural Gas (m3)', quantity: 55000, unit: 'm3', scope: 1, category: 'Stationary Combustion', factor: 2.02, co2e: 111.1, source: 'Gas meter', notes: 'Boiler fuel', verified: true, logged_at: '2024-03-15' },
      { date: '2024-01-25', activity: 'Refrigerant R-410A (kg)', quantity: 50, unit: 'kg', scope: 1, category: 'Fugitive Emissions', factor: 2088, co2e: 104.4, source: 'Service record', notes: 'AC refill', verified: true, logged_at: '2024-01-30' },
      { date: '2024-02-01', activity: 'Company Vehicle Diesel (km)', quantity: 5000, unit: 'km', scope: 1, category: 'Mobile Combustion', factor: 0.24, co2e: 1.2, source: 'Logbook', notes: 'Company vehicle', verified: true, logged_at: '2024-02-05' },
      { date: '2024-03-01', activity: 'Air Travel Short (km)', quantity: 10000, unit: 'km', scope: 3, category: 'Cat 6: Business Travel', factor: 0.255, co2e: 2.55, source: 'Ticket', notes: 'Business trip Mumbai-Delhi', verified: true, logged_at: '2024-03-05' },
      { date: '2024-02-15', activity: 'Road Freight (tonne-km)', quantity: 100000, unit: 't-km', scope: 3, category: 'Cat 4: Upstream Transport & Distribution', factor: 0.062, co2e: 6.2, source: 'Freight invoice', notes: 'Raw material transport', verified: true, logged_at: '2024-02-20' },
      { date: '2024-03-15', activity: 'Air Travel Long (km)', quantity: 5000, unit: 'km', scope: 3, category: 'Cat 6: Business Travel', factor: 0.195, co2e: 0.975, source: 'Ticket', notes: 'International conference', verified: true, logged_at: '2024-03-20' },
    ];
    
    for (const act of activities) {
      await client.query(`
        INSERT INTO emission_activities
        (user_id, date, activity, quantity, unit, scope, category, factor, co2e, source, notes, verified, logged_at, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW())
      `, [userId, act.date, act.activity, act.quantity, act.unit, act.scope, act.category, act.factor, act.co2e, act.source, act.notes, act.verified, act.logged_at]);
    }
    console.log('Emission activities created:', activities.length);
    
    // 5. Create retirements for the user
    const retirements = [
      { user_id: userId, amount: 100, vintage: 2023, project_id: 'VCS-1234', project_name: 'Renewable Energy India', standard: 'VCS', retire_year: 2024, retired_at: '2024-03-15', serial_numbers: 'VCS-1234-100', status: 'retired' },
      { user_id: userId, amount: 50, vintage: 2023, project_id: 'GS-5678', project_name: 'Forest Conservation Brazil', standard: 'GS', retire_year: 2024, retired_at: '2024-06-15', serial_numbers: 'GS-5678-50', status: 'retired' }
    ];
    
    for (const ret of retirements) {
      await client.query(`
        INSERT INTO retirements
        (user_id, amount, vintage, project_id, project_name, standard, retire_year, retired_at, serial_numbers, status, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
      `, [ret.user_id, ret.amount, ret.vintage, ret.project_id, ret.project_name, ret.standard, ret.retire_year, ret.retired_at, ret.serial_numbers, ret.status]);
    }
    console.log('Retirements created:', retirements.length);
    
    // 6. Create some credits
    const credits = [
      { user_id: userId, project_id: 'VCS-1234', project_name: 'Renewable Energy India', standard: 'VCS', vintage: 2023, quantity: 500, price_per_tonne: 15.50, currency: 'USD', status: 'available', created_at: '2024-01-15' },
      { user_id: userId, project_id: 'GS-5678', project_name: 'Forest Conservation Brazil', standard: 'GS', vintage: 2023, quantity: 200, price_per_tonne: 20.00, currency: 'USD', status: 'available', created_at: '2024-02-01' }
    ];
    
    for (const cred of credits) {
      await client.query(`
        INSERT INTO credits
        (user_id, project_id, project_name, standard, vintage, quantity, price_per_tonne, currency, status, created_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      `, [cred.user_id, cred.project_id, cred.project_name, cred.standard, cred.vintage, cred.quantity, cred.price_per_tonne, cred.currency, cred.status, cred.created_at]);
    }
    console.log('Credits created:', credits.length);
    
    await client.query('COMMIT');
    console.log('All test data seeded successfully!');
    
  } catch (e) {
    await client.query('ROLLBACK');
    console.error('Error:', e.message);
    console.error(e.stack);
  } finally {
    client.release();
    await pool.end();
  }
}

function getPrincipleData(pid) {
  const data = {
    p1: {
      antiCorruptionPolicy: 'Yes',
      accountsPayableDays: 45
    },
    p2: {
      sustainableSourcing: 'Yes',
      eprApplicable: 'Yes'
    },
    p3: {
      ohsSystem: 'ISO 45001',
      ltifrEmployees: 0.5,
      ltifrWorkers: 0.3,
      fatalitiesEmployees: 0,
      fatalitiesWorkers: 0,
      wellbeingSpendPct: 2.5,
      workplaceAccessible: true,
      equalOpportunityPolicy: true,
      lifeInsuranceEmployees: true,
      lifeInsuranceWorkers: true,
      assessmentHealthSafetyPct: 100,
      assessmentWorkingCondsPct: 95
    },
    p4: {
      stakeholderProcess: 'Regular stakeholder engagement through surveys, meetings, and grievance mechanisms.'
    },
    p5: {
      femaleWagesPct: 95,
      hrFocalPoint: 'Yes',
      poshTotalComplaints: 0,
      poshPct: 0,
      poshUpheld: 0,
      hrInContracts: true,
      assessChildLabourPct: 100,
      assessSexHarassPct: 100
    },
    p6: {
      patScheme: 'Yes',
      ghgReductionProject: 'Yes',
      envCompliance: true,
      wasteMgmtPractices: 'Implemented waste segregation, recycling, and composting programs. Zero waste to landfill target by 2025.',
      energyData: {
        totalConsumption: 500000,
        renewableConsumption: 50000,
        renewablePercentage: 10,
        gridElectricity: 4000000,
        fuelConsumption: { diesel: 50000, petrol: 10000, naturalGas: 200000 },
        intensity: 2.5
      },
      waterData: {
        withdrawal: 100000,
        consumption: 80000,
        recycled: 20000,
        intensity: 0.5
      },
      wasteData: {
        totalGenerated: 5000,
        hazardous: 1000,
        nonHazardous: 4000,
        recycled: 3000,
        landfilled: 1500,
        composted: 500,
        intensity: 0.1
      }
    },
    p7: {
      tradeAffiliations: 'Member of CII, FICCI, and ICC.'
    },
    p8: {
      msmeSourcingPct: 25,
      localSourcingPct: 40,
      csrBeneficiaries: 5000
    },
    p9: {
      dataBreaches: 0,
      piiBreachesPct: 0,
      cyberSecurityPolicy: 'Yes'
    }
  };
  return data[pid] || {};
}