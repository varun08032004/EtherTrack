const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false }
});

// Import pdfGenerator functions
const { generateReport } = require('./services/pdfGenerator');
// Import the BRSR adapter to assemble the payload
const { assembleBrsrPayload } = require('./services/brsrPdfAdapter');

// Provenance constants (matching routes/reports.js)
const PROVENANCE = {
  DEMONSTRATION: 'DEMONSTRATION',
  CUSTOMER_DRAFT: 'CUSTOMER_DRAFT',
  CUSTOMER_REVIEWED: 'CUSTOMER_REVIEWED',
};
const TEST_ORG_ID = '00000000-0000-0000-0000-000000000001';

const buildFilename = (type, year, orgName, provenance = null) => {
  const safe = (s) => String(s || 'org').replace(/[^a-zA-Z0-9]/g, '_').slice(0, 40);
  const map = {
    'ghg-protocol': `ethertrack_ghg_protocol_FY${year}_${safe(orgName)}.pdf`,
    'brsr':         `ethertrack_brsr_core_FY${year}_${safe(orgName)}.pdf`,
    'cdp':          `ethertrack_cdp_climate_FY${year}_${safe(orgName)}.pdf`,
    'tcfd':         `ethertrack_tcfd_FY${year}_${safe(orgName)}.pdf`,
    'gri':          `ethertrack_gri_FY${year}_${safe(orgName)}.pdf`,
  };
  const base = map[type] || `ethertrack_report_FY${year}.pdf`;
  if (provenance === PROVENANCE.DEMONSTRATION) {
    return base.replace('.pdf', '_DEMONSTRATION.pdf');
  }
  return base;
};

const userId = 'c83408a5-926c-4c45-b9c8-48e1c35d3c20';
const orgId = '00000000-0000-0000-0000-000000000001';
const year = 2024;

const artifactsDir = path.join(__dirname, 'artifacts', 'report-verification');
if (!fs.existsSync(artifactsDir)) {
  fs.mkdirSync(artifactsDir, { recursive: true });
}

async function query(sql, params) {
  const client = await pool.connect();
  try {
    const result = await client.query(sql, params);
    return result.rows;
  } finally {
    client.release();
  }
}

async function getTestData() {
  console.log('=== Fetching test data ===');
  
  const [secA, secB, principlesRows, environmental, emissionRows, retirementRows, profileRows, ledgerRows, retirementsRows] = await Promise.all([
    query(`SELECT entity, business, workforce, structure, grievance FROM brsr_section_a WHERE org_id = $1 AND year = $2`, [orgId, year]),
    query(`SELECT policy_matrix AS "policyMatrix", non_coverage AS "nonCoverage", governance FROM brsr_section_b WHERE org_id = $1 AND year = $2`, [orgId, year]),
    query(`SELECT principle_id, data FROM brsr_principles WHERE org_id = $1 AND year = $2`, [orgId, year]),
    query(`SELECT energy, water, waste FROM brsr_environmental WHERE user_id = $1 AND year = $2`, [userId, year]),
    query(`SELECT COALESCE(SUM(co2e) FILTER (WHERE scope = 1), 0) AS scope1, COALESCE(SUM(co2e) FILTER (WHERE scope = 2), 0) AS scope2, COALESCE(SUM(co2e) FILTER (WHERE scope = 3), 0) AS scope3 FROM emission_activities WHERE user_id = $1 AND EXTRACT(YEAR FROM date) = $2`, [userId, year]),
    query(`SELECT COALESCE(SUM(amount), 0) AS retired_tco2e FROM retirements WHERE retired_by = $1 AND retire_year = $2`, [userId, year]),
    query(`SELECT company_name, company_cin, company_gstin, company_pan, company_type, industry, revenue_cr, employees, base_year, net_zero_year FROM emission_profiles WHERE user_id = $1 LIMIT 1`, [userId]),
    query(`SELECT * FROM ghg_ledger WHERE posted_by = $1 ORDER BY activity_date DESC LIMIT 100`, [userId]),
    query(`SELECT * FROM retirements WHERE retired_by = $1`, [userId]),
  ]);

  console.log('secA rows:', secA.length);
  console.log('secB rows:', secB.length);
  console.log('principles rows:', principlesRows.length);
  console.log('environmental rows:', environmental.length);

  const principleMap = {};
  for (const row of principlesRows) {
    principleMap[row.principle_id] = row.data;
  }
  const env = environmental[0];
  if (env) {
    principleMap.p6 = { energyData: env.energy, waterData: env.water, wasteData: env.waste };
  }

  const em = emissionRows[0] || {};
  const re = retirementRows[0] || { retired_tco2e: 0 };
  const pr = profileRows[0] || {};
  const secAEntity = secA[0]?.entity || {};

  const orgName = pr.company_name || 'Test Corporation Ltd';

  // Merge BRSR Section A entity fields into profile for Section A template
  const profile = {
    // From emission_profiles (base)
    company_name: pr.company_name || 'Test Corporation Ltd',
    company_cin: pr.company_cin || null,
    company_gstin: pr.company_gstin || null,
    company_pan: pr.company_pan || null,
    company_type: pr.company_type || null,
    industry: pr.industry || null,
    revenue_cr: pr.revenue_cr || null,
    employees: pr.employees || null,
    base_year: pr.base_year || null,
    net_zero_year: pr.net_zero_year || null,
    // From BRSR Section A entity (for Section A template) - map camelCase from DB to snake_case for template
    year_of_incorporation: secAEntity.yearIncorporation || pr.base_year || null,
    registered_address: secAEntity.regOfficeAddress || null,
    corporate_address: secAEntity.corpOfficeAddress || null,
    email: secAEntity.email || null,
    telephone: secAEntity.telephone || null,
    website: secAEntity.website || null,
    stock_exchange: (secAEntity.listedNSE ? 'NSE' : '') + (secAEntity.listedBSE ? (secAEntity.listedNSE ? ', ' : '') + 'BSE' : '') || null,
    paid_up_capital: secAEntity.paidUpCapital || null,
    contact_name: secAEntity.contactName || null,
    contact_designation: secAEntity.contactDesignation || null,
    contact_phone: secAEntity.contactTelephone || null,
    contact_email: secAEntity.contactEmail || null,
    reporting_boundary: secAEntity.reportingBoundary || null,
    // From emission_profiles
    company_cin: pr.company_cin || null,
    company_gstin: pr.company_gstin || null,
    company_pan: pr.company_pan || null,
    company_type: pr.company_type || null,
    industry: pr.industry || null,
    revenue_cr: pr.revenue_cr || null,
    employees: pr.employees || null,
    base_year: pr.base_year || null,
    net_zero_year: pr.net_zero_year || null,
  };

  // Build snapshot and assemble BRSR payload
  const snapshot = {
    sectionA: secA[0] || null,
    sectionB: secB[0] || null,
    principles: principleMap,
  };

  const { brsr, energyData, waterData, wasteData } = assembleBrsrPayload(snapshot);

  return {
    orgName,
    year,
    profile,
    brsr,
    energyData: env?.energy || null,
    waterData: env?.water || null,
    wasteData: env?.waste || null,
    emissions: [
      { scope: 1, co2e: parseFloat(em.scope1 || 0) },
      { scope: 2, co2e: parseFloat(em.scope2 || 0) },
      { scope: 3, co2e: parseFloat(em.scope3 || 0) },
    ],
    retirements: [{ amount: parseFloat(re.retired_tco2e || 0) }],
    previousYearEmissions: [],
    gridEmissionFactor: 0.727,
    gridEFVersion: 'CEA V20.0 Dec 2024',
    pppRate: 27.3,
    pppRateSource: 'IMF WEO April 2025',
    ledgerEntries: ledgerRows,
    retirements: retirementsRows,
    // credits: creditsRows,
    provenance: 'DEMONSTRATION', // Test org data is synthetic
    gri: {}, // Empty - no GRI-specific data available; template will show "Not disclosed"
  };
}

async function generateAndSave(reportType, data) {
  console.log(`\n=== Generating ${reportType} report ===`);
  const start = Date.now();
  
  try {
    const pdfBuffer = await generateReport(reportType, data);
    const elapsed = Date.now() - start;
    
    const filename = buildFilename(reportType, year, data.orgName, data.provenance);
    const filepath = path.join(artifactsDir, filename);
    
    fs.writeFileSync(filepath, pdfBuffer);
    
    const stats = fs.statSync(filepath);
    const sha256 = require('crypto').createHash('sha256').update(pdfBuffer).digest('hex').toUpperCase();
    
    console.log(`✓ ${reportType} generated in ${elapsed}ms`);
    console.log(`  File: ${filename}`);
    console.log(`  Size: ${(stats.size / 1024).toFixed(1)} KB`);
    console.log(`  SHA-256: ${sha256}`);
    
    return { reportType, elapsed, filename, size: stats.size, sha256 };
  } catch (err) {
    console.error(`✗ ${reportType} failed:`, err.message);
    return { reportType, error: err.message };
  }
}

async function main() {
  console.log('Starting 5-report generation...\n');
  
  const data = await getTestData();
  
  console.log('\nData summary:');
  console.log(`  Org: ${data.orgName}`);
  console.log(`  Year: ${data.year}`);
  console.log(`  Emissions: Scope 1: ${data.emissions[0].co2e}, Scope 2: ${data.emissions[1].co2e}, Scope 3: ${data.emissions[2].co2e}`);
  console.log(`  Retirements: ${data.retirements[0]?.amount ?? 0} tCO2e`);
  console.log(`  Ledger entries: ${data.ledgerEntries.length}`);
  console.log(`  Retirements rows: ${data.retirements.length}`);
  console.log(`  Credits rows: ${data.credits?.length ?? 0}`);
  console.log(`  BRSR keys: ${Object.keys(data.brsr).join(', ')}`);
  console.log(`  BRSR has business_activities: ${data.brsr.business_activities ? 'Yes' : 'No'}`);
  console.log(`  BRSR has policy_covers: ${data.brsr.policy_covers ? 'Yes' : 'No'}`);
  console.log(`  BRSR has anti_corruption_policy: ${data.brsr.anti_corruption_policy ? 'Yes' : 'No'}`);
  
  const reportTypes = ['ghg-protocol', 'brsr', 'cdp', 'tcfd', 'gri'];
  const results = [];
  
  for (const type of reportTypes) {
    const result = await generateAndSave(type, data);
    results.push(result);
  }
  
  console.log('\n=== SUMMARY ===');
  console.table(results.map(r => ({
    Report: r.reportType,
    Time_ms: r.elapsed || 'FAILED',
    Size_KB: r.size ? (r.size / 1024).toFixed(1) : 'N/A',
    SHA256: r.sha256 ? r.sha256.slice(0, 16) + '...' : 'N/A',
    Status: r.error ? 'FAILED' : 'OK'
  })));
  
  // Save summary JSON
  const summaryPath = path.join(artifactsDir, 'generation-summary.json');
  fs.writeFileSync(summaryPath, JSON.stringify({
    timestamp: new Date().toISOString(),
    orgId,
    userId,
    year,
    results
  }, null, 2));
  
  console.log(`\nSummary saved to: ${summaryPath}`);
  console.log(`PDFs saved to: ${artifactsDir}`);
  
  await pool.end();
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});