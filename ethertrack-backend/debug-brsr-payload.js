const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
const { assembleBrsrPayload } = require('./services/brsrPdfAdapter');

const userId = 'c83408a5-926c-4c45-b9c8-48e1c35d3c20';
const orgId = '00000000-0000-0000-0000-000000000001';
const year = 2024;

async function debug() {
  const client = await pool.connect();
  try {
    const [secA, secB, principlesRows, environmental] = await Promise.all([
      client.query(`SELECT entity, business, workforce, structure, grievance FROM brsr_section_a WHERE org_id = $1 AND year = $2`, [orgId, year]),
      client.query(`SELECT policy_matrix AS "policyMatrix", non_coverage AS "nonCoverage", governance FROM brsr_section_b WHERE org_id = $1 AND year = $2`, [orgId, year]),
      client.query(`SELECT principle_id, data FROM brsr_principles WHERE org_id = $1 AND year = $2`, [orgId, year]),
      client.query(`SELECT energy, water, waste FROM brsr_environmental WHERE user_id = $1 AND year = $2`, [userId, year]),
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

    console.log('=== SNAPSHOT ===');
    console.log('sectionA keys:', Object.keys(snapshot.sectionA || {}));
    console.log('sectionB keys:', Object.keys(snapshot.sectionB || {}));
    console.log('principles keys:', Object.keys(snapshot.principles || {}));
    
    const { brsr, energyData, waterData, wasteData } = assembleBrsrPayload(snapshot);
    
    console.log('\n=== BRSR OBJECT KEYS ===');
    console.log(Object.keys(brsr).sort());
    
    console.log('\n=== KEY BRSR FIELDS ===');
    const checkFields = [
      'company_cin', 'company_name', 'registered_address', 'corporate_address',
      'business_activities', 'products_services', 'ops_plants_national',
      'emp_perm_total', 'emp_perm_male', 'emp_perm_female',
      'women_bod_total', 'women_bod_no', 'women_kmp_total', 'women_kmp_no',
      'subsidiaries', 'grievance_rows',
      'policy_covers', 'policy_board_approved', 'director_statement',
      'anti_corruption_policy', 'sustainable_sourcing', 'ohs_system',
      'stakeholder_process', 'female_wages_pct', 'trade_affiliations',
      'msme_sourcing_pct', 'csr_beneficiaries', 'data_breaches'
    ];
    
    for (const field of checkFields) {
      const val = brsr[field];
      console.log(`  ${field}: ${val === undefined ? 'UNDEFINED' : val === null ? 'NULL' : typeof val === 'object' ? 'OBJECT' : String(val).substring(0, 50)}`);
    }
  } finally { client.release(); await pool.end(); }
}

debug().catch(console.error);