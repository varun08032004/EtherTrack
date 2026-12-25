const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } });
const { safeQuery } = require('./db/pool');
const { assembleBrsrPayload } = require('./services/brsrPdfAdapter');

const userId = 'c83408a5-926c-4c45-b9c8-48e1c35d3c20';
const orgId = '00000000-0000-0000-0000-000000000001';
const year = 2024;

async function debug() {
  const client = await pool.connect();
  try {
    const scopeId = orgId;
    const isOrgScoped = true;
    
    const secA = await safeQuery(
      `SELECT entity, business, workforce, structure, grievance
       FROM brsr_section_a WHERE org_id = $1 AND year = $2`,
      [scopeId, year]
    );
    const secB = await safeQuery(
      `SELECT policy_matrix AS "policyMatrix", non_coverage AS "nonCoverage", governance
       FROM brsr_section_b WHERE org_id = $1 AND year = $2`,
      [scopeId, year]
    );
    const principlesRows = await safeQuery(
      `SELECT principle_id, data FROM brsr_principles WHERE org_id = $1 AND year = $2`,
      [scopeId, year]
    );
    const environmental = await safeQuery(
      `SELECT energy, water, waste FROM brsr_environmental WHERE user_id = $1 AND year = $2`,
      [userId, year]
    );
    const emissionRows = await safeQuery(
      `SELECT
         COALESCE(SUM(co2e) FILTER (WHERE scope = 1), 0) AS scope1,
         COALESCE(SUM(co2e) FILTER (WHERE scope = 2), 0) AS scope2,
         COALESCE(SUM(co2e) FILTER (WHERE scope = 3), 0) AS scope3
       FROM emission_activities
       WHERE org_id = $1 AND EXTRACT(YEAR FROM date) = $2`,
      [scopeId, year]
    );
    const retirementRows = await safeQuery(
      `SELECT COALESCE(SUM(amount), 0) AS retired_tco2e
       FROM retirements
       WHERE retire_year = $2
         AND retired_by IN (SELECT id FROM users WHERE org_id = $1)`,
      [scopeId, year]
    ).catch(() => ({ rows: [{ retired_tco2e: 0 }] }));
    const profileRows = await safeQuery(
      `SELECT company_name, company_cin, company_gstin, company_pan, company_type,
              industry AS industry, revenue_cr, employees, base_year, net_zero_year
       FROM emission_profiles WHERE user_id = $1 LIMIT 1`,
      [userId]
    ).catch(() => ({ rows: [] }));

    const principleMap = {};
    for (const row of principlesRows.rows) {
      principleMap[row.principle_id] = row.data;
    }
    const env = environmental.rows[0];
    if (env) {
      principleMap.p6 = { energyData: env.energy, waterData: env.water, wasteData: env.waste };
    }

    const snapshot = {
      sectionA:   secA.rows[0]  || null,
      sectionB:   secB.rows[0]  || null,
      principles: principleMap,
    };

    const { brsr, energyData, waterData, wasteData } = assembleBrsrPayload(snapshot);
    
    const em = emissionRows.rows[0]   || {};
    const re = retirementRows.rows[0] || {};
    const pr = profileRows.rows[0]    || {};
    
    const orgName = pr.company_name || 'Organisation';
    const brsrEntity = brsr || {};
    
    // Replicate the profile construction logic from assembleBrsrData
    const profile = {
      // From emission_profiles (base)
      company_cin:   pr.company_cin    || null,
      company_gstin: pr.company_gstin  || null,
      company_pan:   pr.company_pan    || null,
      company_type:  pr.company_type   || null,
      industry:      pr.industry       || brsrEntity.industry || null,
      revenue_cr:    pr.revenue_cr     || null,
      employees:     pr.employees      || null,
      base_year:     pr.base_year      || null,
      net_zero_year: pr.net_zero_year  || null,
      // From BRSR Section A entity (for Section A template)
      year_of_incorporation: brsrEntity.year_of_incorporation || null,
      registered_address: brsrEntity.registered_address || null,
      corporate_address: brsrEntity.corporate_address || null,
      email:         brsrEntity.email         || null,
      telephone:     brsrEntity.telephone     || null,
      website:       brsrEntity.website       || null,
      stock_exchange: brsrEntity.stock_exchange || null,
      paid_up_capital: brsrEntity.paid_up_capital || null,
      contact_name:  brsrEntity.contact_name  || null,
      contact_designation: brsrEntity.contact_designation || null,
      contact_phone: brsrEntity.contact_phone || null,
      contact_email: brsrEntity.contact_email || null,
      reporting_boundary: brsrEntity.reporting_boundary || null,
      // From emission_profiles
      company_cin:   pr.company_cin    || brsrEntity.company_cin   || null,
      company_gstin: pr.company_gstin  || null,
      company_pan:   pr.company_pan    || null,
      company_type:  pr.company_type   || null,
      industry:      pr.industry       || brsrEntity.industry || null,
      revenue_cr:    pr.revenue_cr     || null,
      employees:     pr.employees      || null,
      base_year:     pr.base_year      || null,
      net_zero_year: pr.net_zero_year  || null,
    };
    profile.company_cin = pr.company_cin || brsrEntity.company_cin || null;

    console.log('=== PROFILE FROM ASSEMBLE ===');
    const checkFields = [
      'year_of_incorporation', 'registered_address', 'corporate_address',
      'email', 'telephone', 'website', 'stock_exchange', 'paid_up_capital',
      'contact_name', 'contact_designation', 'contact_phone', 'contact_email',
      'reporting_boundary', 'company_cin', 'company_gstin', 'company_pan',
      'company_type', 'industry', 'revenue_cr', 'employees', 'base_year', 'net_zero_year'
    ];
    
    for (const field of checkFields) {
      const val = profile[field];
      console.log(`  ${field}: ${val === undefined ? 'UNDEFINED' : val === null ? 'NULL' : String(val).substring(0, 80)}`);
    }
  } finally { await pool.end(); }
}

debug().catch(console.error);