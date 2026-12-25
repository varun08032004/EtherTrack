const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });

const PRINCIPLE_ORDER = ['p1','p2','p3','p4','p5','p6','p7','p8','p9'];

const yn = (v) => v === true ? 'Yes' : v === false ? 'No' : null;

const pct = (num, den) => {
  if (!den) return null;
  return +((Number(num)||0) / den * 100).toFixed(1);
};

function buildSectionA(sA) {
  console.log('buildSectionA called with sA:', sA ? Object.keys(sA) : 'null');
  sA = sA || {};
  const e  = sA.entity    || {};
  const b  = sA.business  || {};
  const w  = sA.workforce || {};
  const s  = sA.structure || {};
  const g  = sA.grievance || {};

  console.log('e:', e ? Object.keys(e) : 'null');
  console.log('b:', b ? Object.keys(b) : 'null');
  console.log('w:', w ? Object.keys(w) : 'null');
  console.log('s:', s ? Object.keys(s) : 'null');
  console.log('g:', g ? Object.keys(g) : 'null');

  const empPermTotal  = (w.empPermMale  ||0)+(w.empPermFemale  ||0)+(w.empPermOther  ||0);
  const empOtherTotal = (w.empOtherMale ||0)+(w.empOtherFemale ||0)+(w.empOtherOther ||0);
  const empTotal      = empPermTotal + empOtherTotal;
  const wkrPermTotal  = (w.workerPermMale  ||0)+(w.workerPermFemale  ||0)+(w.workerPermOther  ||0);
  const wkrOtherTotal = (w.workerOtherMale ||0)+(w.workerOtherFemale ||0)+(w.workerOtherOther ||0);
  const wkrTotal      = wkrPermTotal + wkrOtherTotal;

  console.log('empPermTotal:', empPermTotal);
  console.log('womenBodTotal:', w.womenBodTotal);
  console.log('womenBodNo:', w.womenBodNo);

  const result = {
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

    business_activities: (b.activities||[]).map(a=>({
      main_activity:     a.mainActivity,
      business_activity: a.businessActivity,
      turnover_pct:      a.turnoverPct,
    })),
    products_services: (b.products||[]).map(p=>({
      product:      p.productDescription,
      nic_code:     p.nicCode,
      turnover_pct: p.turnoverPct,
    })),

    ops_plants_national:  b.nationalPlants      ?? null,
    ops_offices_national: b.nationalOffices     ?? null,
    ops_total_national:   (b.nationalPlants||b.nationalOffices)
                          ? (b.nationalPlants||0)+(b.nationalOffices||0) : null,
    ops_plants_intl:      b.internationalPlants  ?? null,
    ops_offices_intl:     b.internationalOffices ?? null,
    ops_total_intl:       (b.internationalPlants||b.internationalOffices)
                          ? (b.internationalPlants||0)+(b.internationalOffices||0) : null,
    markets_national_states:  b.nationalLocations     ?? null,
    markets_intl_countries:   b.internationalLocations ?? null,
    exports_pct:              b.exportsPct             ?? null,
    customer_types:           b.customerTypes          || null,

    emp_perm_total:      empPermTotal  || null,
    emp_perm_male:       w.empPermMale  ?? null,
    emp_perm_male_pct:   pct(w.empPermMale, empPermTotal),
    emp_perm_female:     w.empPermFemale ?? null,
    emp_perm_female_pct: pct(w.empPermFemale, empPermTotal),
    emp_other_total:     empOtherTotal || null,
    emp_other_male:      w.empOtherMale  ?? null,
    emp_other_male_pct:  pct(w.empOtherMale, empOtherTotal),
    emp_other_female:    w.empOtherFemale ?? null,
    emp_other_female_pct:pct(w.empOtherFemale, empOtherTotal),
    emp_total:           empTotal || null,
    emp_total_male:      (w.empPermMale||0)+(w.empOtherMale||0) || null,
    emp_total_male_pct:  pct((w.empPermMale||0)+(w.empOtherMale||0), empTotal),
    emp_total_female:    (w.empPermFemale||0)+(w.empOtherFemale||0) || null,
    emp_total_female_pct:pct((w.empPermFemale||0)+(w.empOtherFemale||0), empTotal),

    wkr_perm_total:       wkrPermTotal  || null,
    wkr_perm_male:        w.workerPermMale  ?? null,
    wkr_perm_male_pct:    pct(w.workerPermMale, wkrPermTotal),
    wkr_perm_female:      w.workerPermFemale ?? null,
    wkr_perm_female_pct:  pct(w.workerPermFemale, wkrPermTotal),
    wkr_other_total:      wkrOtherTotal || null,
    wkr_other_male:       w.workerOtherMale  ?? null,
    wkr_other_male_pct:   pct(w.workerOtherMale, wkrOtherTotal),
    wkr_other_female:     w.workerOtherFemale ?? null,
    wkr_other_female_pct: pct(w.workerOtherFemale, wkrOtherTotal),
    wkr_total:            wkrTotal || null,
    wkr_total_male:       (w.workerPermMale||0)+(w.workerOtherMale||0) || null,
    wkr_total_male_pct:   pct((w.workerPermMale||0)+(w.workerOtherMale||0), wkrTotal),
    wkr_total_female:     (w.workerPermFemale||0)+(w.workerOtherFemale||0) || null,
    wkr_total_female_pct: pct((w.workerPermFemale||0)+(w.workerOtherFemale||0), wkrTotal),

    women_bod_total:  w.womenBodTotal ?? null,
    women_bod_no:     w.womenBodNo    ?? null,
    women_bod_pct:    w.womenBoardPct ?? pct(w.womenBodNo, w.womenBodTotal),
    women_kmp_total:  w.womenKmpTotal ?? null,
    women_kmp_no:     w.womenKmpNo    ?? null,
    women_kmp_pct:    w.womenKmpPct   ?? pct(w.womenKmpNo, w.womenKmpTotal),

    subsidiaries: (s.entities||[]).map(ent=>({
      name:         ent.name,
      type:         ent.type,
      shares_pct:   ent.sharesPct,
      br_initiative:yn(ent.participatesBR),
    })),
    csr_applicable: yn(s.csrApplicable),
    csr_turnover:   s.turnoverRs  ?? null,
    csr_net_worth:  s.netWorthRs  ?? null,

    grievance_rows: g.rows || [],
  };

  console.log('Result keys:', Object.keys(result));
  console.log('business_activities:', result.business_activities);
  console.log('products_services:', result.products_services);
  console.log('ops_plants_national:', result.ops_plants_national);
  console.log('emp_perm_total:', result.emp_perm_total);
  console.log('women_bod_total:', result.women_bod_total);
  console.log('women_bod_no:', result.women_bod_no);
  console.log('subsidiaries:', result.subsidiaries);
  console.log('grievance_rows:', result.grievance_rows);

  return result;
}

async function check() {
  const client = await pool.connect();
  try {
    const orgId = '00000000-0000-0000-0000-000000000001';
    const year = 2024;

    const secA = await client.query('SELECT entity, business, workforce, structure, grievance FROM brsr_section_a WHERE org_id = $1 AND year = $2', [orgId, year]);
    
    const sectionA = secA.rows[0];
    console.log('sectionA keys:', Object.keys(sectionA));
    
    const result = buildSectionA(sectionA);
    
  } finally {
    client.release();
    await pool.end()
  }
}
check().catch(console.error);