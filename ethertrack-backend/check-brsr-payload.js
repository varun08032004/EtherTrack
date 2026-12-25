const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

const PRINCIPLE_ORDER = ['p1','p2','p3','p4','p5','p6','p7','p8','p9'];

const yn = (v) => v === true ? 'Yes' : v === false ? 'No' : null;

const pct = (num, den) => {
  if (!den) return null;
  return +((Number(num)||0) / den * 100).toFixed(1);
};

const joinLabelled = (matrixObj, fieldKey) => {
  const parts = PRINCIPLE_ORDER
    .map(pid => ({ pid, val: matrixObj?.[pid]?.[fieldKey] }))
    .filter(({ val }) => val != null && val !== '');
  return parts.length ? parts.map(({ pid, val }) => `${pid.toUpperCase()}: ${val}`).join('; ') : null;
};

const toArray9 = (matrixObj, fieldKey, mapFn = yn) =>
  PRINCIPLE_ORDER.map(pid => mapFn(matrixObj?.[pid]?.[fieldKey] ?? null));

function buildSectionA(sA) {
  sA = sA || {};
  const e  = sA.entity    || {};
  const b  = sA.business  || {};
  const w  = sA.workforce || {};
  const s  = sA.structure || {};
  const g  = sA.grievance || {};

  const empPermTotal  = (w.empPermMale  ||0)+(w.empPermFemale  ||0)+(w.empPermOther  ||0);
  const empOtherTotal = (w.empOtherMale ||0)+(w.empOtherFemale ||0)+(w.empOtherOther ||0);
  const empTotal      = empPermTotal + empOtherTotal;
  const wkrPermTotal  = (w.workerPermMale  ||0)+(w.workerPermFemale  ||0)+(w.workerPermOther  ||0);
  const wkrOtherTotal = (w.workerOtherMale ||0)+(w.workerOtherFemale ||0)+(w.workerOtherOther ||0);
  const wkrTotal      = wkrPermTotal + wkrOtherTotal;

  return {
    company_cin:        e.cin                     || null,
    registered_address: e.regOfficeAddress        || null,
    corporate_address:  e.corpOfficeAddress       || null,
    email:              e.email                   || null,
    telephone:          e.telephone               || null,
    website:            e.website                 || null,
    stock_exchange:     [e.listedNSE&&'NSE', e.listedBSE&&'BSE'].filter(Boolean).join(', ') || null,
    paid_up_capital:    e.paidUpCapital            ?? null,
    contact_name:       e.contactName             || null,
    contact_designation:e.contactDesignation      || null,
    contact_phone:      e.contactTelephone        || null,
    contact_email:      e.contactEmail            || null,
    reporting_boundary: e.reportingBoundary === 'consolidated' ? 'Consolidated'
                      : e.reportingBoundary === 'standalone'   ? 'Standalone' : null,
    year_of_incorporation: e.yearIncorporation    ?? null,
    industry:           e.industry                || null,
  };
}

function buildSectionB(sB) {
  sB = sB || {};
  const pm  = sB.policyMatrix || {};
  const nc  = sB.nonCoverage  || {};
  const gov = sB.governance   || {};

  const reviewFreq = PRINCIPLE_ORDER.map(pid => gov.reviewFrequency?.[pid] || null);

  return {
    policy_covers:         toArray9(pm, 'hasPolicy'),
    policy_board_approved: toArray9(pm, 'boardApproved'),
    policy_procedures:     toArray9(pm, 'hasPolicy'),
    policy_value_chain:    toArray9(pm, 'extendsToValueChain'),
    policy_web_link:       joinLabelled(pm, 'weblink'),
    certifications:        joinLabelled(pm, 'standards'),
    commitments_goals:     joinLabelled(pm, 'commitments'),
    commitments_performance:joinLabelled(pm, 'performance'),

    director_statement:      gov.directorStatement || null,
    highest_authority:       [gov.responsibleName, gov.responsibleDesignation].filter(Boolean).join(' — ') || null,
    sustainability_committee:gov.responsibleName ? 'Yes' : null,

    review_performance:         reviewFreq,
    review_frequency:           reviewFreq,
    review_compliance:          reviewFreq,
    review_compliance_frequency:reviewFreq,

    external_assessment: PRINCIPLE_ORDER.map(() => yn(gov.independentAssessment)),

    no_reason_not_material: PRINCIPLE_ORDER.map(pid => nc[pid]?.reason === 'not_material' ? 'Yes' : null),
    no_reason_not_ready:    PRINCIPLE_ORDER.map(pid => nc[pid]?.reason === 'not_ready'    ? 'Yes' : null),
    no_reason_no_resources: PRINCIPLE_ORDER.map(pid => nc[pid]?.reason === 'no_resources' ? 'Yes' : null),
    no_reason_planned_next: PRINCIPLE_ORDER.map(pid => nc[pid]?.reason === 'planned_next' ? 'Yes' : null),
    no_reason_other:        PRINCIPLE_ORDER.map(pid => nc[pid]?.reason === 'other' ? (nc[pid].notes||'Yes') : null),
  };
}

function buildPrinciples(principles = {}) {
  const p1 = principles.p1 || {};
  const p2 = principles.p2 || {};
  const p3 = principles.p3 || {};
  const p4 = principles.p4 || {};
  const p5 = principles.p5 || {};
  const p7 = principles.p7 || {};
  const p8 = principles.p8 || {};
  const p9 = principles.p9 || {};

  return {
    anti_corruption_policy:  p1.antiCorruptionPolicy  || null,
    accounts_payable_days:   p1.accountsPayableDays   ?? null,
    sustainable_sourcing:    p2.sustainableSourcing    || null,
    epr_applicable:          p2.eprApplicable          || null,
    ohs_system:              p3.ohsSystem              || null,
    ltifr_employees:         p3.ltifrEmployees         ?? null,
    ltifr_workers:           p3.ltifrWorkers           ?? null,
    fatalities_employees:    p3.fatalitiesEmployees    ?? null,
    fatalities_workers:      p3.fatalitiesWorkers      ?? null,
    wellbeing_spend_pct:     p3.wellbeingSpendPct      ?? null,
    workplace_accessible:    p3.workplaceAccessible    || null,
    equal_opportunity_policy:p3.equalOpportunityPolicy || null,
    life_insurance_emp:      p3.lifeInsuranceEmployees || null,
    life_insurance_wkr:      p3.lifeInsuranceWorkers   || null,
    assessment_hs_pct:       p3.assessmentHealthSafetyPct ?? null,
    assessment_wc_pct:       p3.assessmentWorkingCondsPct ?? null,
    stakeholder_process:     p4.stakeholderProcess     || null,
    female_wages_pct:        p5.femaleWagesPct         ?? null,
    hr_focal_point:          p5.hrFocalPoint           || null,
    posh_total:              p5.poshTotalComplaints    ?? null,
    posh_pct:                p5.poshPct                ?? null,
    posh_upheld:             p5.poshUpheld             ?? null,
    hr_in_contracts:         p5.hrInContracts          || null,
    assess_child_labour_pct: p5.assessChildLabourPct   ?? null,
    assess_sex_harass_pct:   p5.assessSexHarassPct     ?? null,
    trade_affiliations:      p7.tradeAffiliations      ?? null,
    msme_sourcing_pct:       p8.msmeSourcingPct        ?? null,
    local_sourcing_pct:      p8.localSourcingPct       ?? null,
    csr_beneficiaries:       p8.csrBeneficiaries       ?? null,
    data_breaches:           p9.dataBreaches           ?? null,
    pii_breaches_pct:        p9.piiBreachesPct         ?? null,
    cyber_security_policy:   p9.cyberSecurityPolicy    || null,
  };
}

function assembleBrsrPayload(snapshot = {}) {
  const { sectionA = {}, sectionB = {}, principles = {} } = snapshot;

  const p6         = principles.p6  || {};
  const energyData = p6.energyData  || null;
  const waterData  = p6.waterData   || null;
  const wasteData  = p6.wasteData   || null;

  const brsr = {
    ...buildSectionA(sectionA),
    ...buildSectionB(sectionB),
    ...buildPrinciples(principles),
    pat_scheme:               principles.p6?.patScheme            || null,
    ghg_reduction_project:    principles.p6?.ghgReductionProject  || null,
    env_compliance:           principles.p6?.envCompliance        || null,
    waste_management_practices: principles.p6?.wasteMgmtPractices || null,
  };

  return { brsr, energyData, waterData, wasteData };
}

async function check() {
  const client = await pool.connect();
  try {
    const orgId = '00000000-0000-0000-0000-000000000001';
    const userId = 'c83408a5-926c-4c45-b9c8-48e1c35d3c20';
    const year = 2024;

    const [secA, secB, principlesRows, environmental] = await Promise.all([
      client.query('SELECT entity, business, workforce, structure, grievance FROM brsr_section_a WHERE org_id = $1 AND year = $2', [orgId, year]),
      client.query('SELECT policy_matrix, non_coverage, governance FROM brsr_section_b WHERE org_id = $1 AND year = $2', [orgId, year]),
      client.query('SELECT principle_id, data FROM brsr_principles WHERE org_id = $1 AND year = $2', [orgId, year]),
      client.query('SELECT energy, water, waste FROM brsr_environmental WHERE user_id = $1 AND year = $2', [userId, year]),
    ]);

    const principleMap = {};
    for (const row of principlesRows.rows) {
      principleMap[row.principle_id] = row.data;
    }
    const env = environmental.rows[0];
    if (env) {
      principleMap.p6 = { energyData: env.energy, waterData: env.water, wasteData: env.waste };
    }

    const snapshot = {
      sectionA: secA.rows[0] || null,
      sectionB: secB.rows[0] || null,
      principles: principleMap,
    };

    const { brsr } = assembleBrsrPayload(snapshot);

    console.log('=== BRSR Section A fields ===');
    console.log('company_cin:', brsr.company_cin);
    console.log('registered_address:', brsr.registered_address);
    console.log('corporate_address:', brsr.corporate_address);
    console.log('email:', brsr.email);
    console.log('telephone:', brsr.telephone);
    console.log('website:', brsr.website);
    console.log('stock_exchange:', brsr.stock_exchange);
    console.log('paid_up_capital:', brsr.paid_up_capital);
    console.log('contact_name:', brsr.contact_name);
    console.log('contact_designation:', brsr.contact_designation);
    console.log('contact_phone:', brsr.contact_phone);
    console.log('contact_email:', brsr.contact_email);
    console.log('reporting_boundary:', brsr.reporting_boundary);
    console.log('year_of_incorporation:', brsr.year_of_incorporation);
    console.log('industry:', brsr.industry);
    console.log('business_activities:', brsr.business_activities);
    console.log('products_services:', brsr.products_services);
    console.log('ops_plants_national:', brsr.ops_plants_national);
    console.log('emp_perm_total:', brsr.emp_perm_total);
    console.log('women_bod_total:', brsr.women_bod_total);
    console.log('women_bod_no:', brsr.women_bod_no);
    console.log('subsidiaries:', brsr.subsidiaries);
    console.log('grievance_rows:', brsr.grievance_rows);

    console.log('\n=== BRSR Section B fields ===');
    console.log('policy_covers:', brsr.policy_covers);
    console.log('policy_board_approved:', brsr.policy_board_approved);
    console.log('director_statement:', brsr.director_statement);
    console.log('highest_authority:', brsr.highest_authority);
    console.log('sustainability_committee:', brsr.sustainability_committee);

    console.log('\n=== BRSR Principles fields ===');
    console.log('anti_corruption_policy:', brsr.anti_corruption_policy);
    console.log('accounts_payable_days:', brsr.accounts_payable_days);
    console.log('sustainable_sourcing:', brsr.sustainable_sourcing);
    console.log('epr_applicable:', brsr.epr_applicable);
    console.log('ohs_system:', brsr.ohs_system);
    console.log('workplace_accessible:', brsr.workplace_accessible);
    console.log('equal_opportunity_policy:', brsr.equal_opportunity_policy);
    console.log('stakeholder_process:', brsr.stakeholder_process);
    console.log('female_wages_pct:', brsr.female_wages_pct);
    console.log('hr_focal_point:', brsr.hr_focal_point);
    console.log('posh_total:', brsr.posh_total);
    console.log('trade_affiliations:', brsr.trade_affiliations);
    console.log('msme_sourcing_pct:', brsr.msme_sourcing_pct);
    console.log('local_sourcing_pct:', brsr.local_sourcing_pct);
    console.log('csr_beneficiaries:', brsr.csr_beneficiaries);
    console.log('data_breaches:', brsr.data_breaches);
    console.log('cyber_security_policy:', brsr.cyber_security_policy);

  } finally {
    client.release();
    await pool.end();
  }
}
check().catch(console.error);