// End-to-End Integration Test for EtherTrack Carbon Intelligence MVP
// Tests the complete workflow: Upload → Validate → Normalize → Calculate → Post to Ledger → Generate Reports

const { Pool } = require('pg');
const { FileImportAdapter } = require('./src/services/ingestion/file/fileImportAdapter.js');
const { ManualEntryAdapter } = require('./src/services/ingestion/manualEntryAdapter.js');
const { CalculationEngine } = require('./src/services/calculationEngine/CalculationEngine.js');
const { GHGLedgerService } = require('./src/services/ghgLedgerService.js');
const { CachedFactorResolutionService } = require('./src/services/cachedFactorResolutionService.js');
const { ActivityNormalizationEngine } = require('./src/services/activityNormalizationService.js');
const { UnitConversionService } = require('./src/services/unitConversionService.js');
const { buildGRIHTML } = require('./services/pdfGenerator.js');
const { buildGHGHTML } = require('./services/pdfGenerator.js');
const { buildBRSRHTML } = require('./services/pdfGenerator.js');
const { buildCDPHTML } = require('./services/pdfGenerator.js');
const { buildTCFDHTML } = require('./services/pdfGenerator.js');
const { Decimal } = require('decimal.js');
const { createHash } = require('crypto');
const { readFileSync } = require('fs');

const TEST_ORG_ID = '00000000-0000-0000-0000-000000000001';
const TEST_USER_ID = 'c83408a5-926c-4c45-b9c8-48e1c35d3c20';

const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL, 
  ssl: { rejectUnauthorized: false } 
});

// Test CSV Fixture - Contains Scope 1, Scope 2, Scope 3, invalid row, duplicate
const TEST_CSV = `date,activity,quantity,unit,notes,scope
2024-01-15,Diesel (L),500,Generator Set A,1
2024-01-31,Electricity India Location (kWh),45000,Jan electricity bill,2
2024-01-10,Air Travel Short (km),1148,Flight BOM-DEL,3
2024-02-15,Diesel (L),500,Generator Set A - DUPLICATE,1
2024-02-28,Invalid Activity Name,100,Missing factor mapping,2
2024-03-31,Electricity India Location (kWh),42000,Feb electricity bill,2
2024-03-10,Air Travel Long (km),5000,Flight DEL-LHR,3
2024-04-15,LPG (kg),200,Canteen operations,1`;

// Independent CO2e verification using known factors
const EXPECTED_CALCULATIONS = [
  // Scope 1: Diesel 500L × 2.68 kgCO2/L = 1340 kgCO2 = 1.34 tCO2e
  { row: 1, activity: 'Diesel (L)', quantity: 500, unit: 'L', scope: 1, 
    expectedFactor: 2.68, expectedFactorCode: 'FUEL_DIESEL_IPCC_2006', expectedCo2e: 1.34 },
  // Scope 2: Electricity 45000 kWh × 0.000727 tCO2/kWh = 32.715 tCO2e
  { row: 2, activity: 'Electricity India Location (kWh)', quantity: 45000, unit: 'kWh', scope: 2,
    expectedFactor: 0.000727, expectedFactorCode: 'ELEC_GRID_IN_CEA_2024', expectedCo2e: 32.715 },
  // Scope 3: Air Travel Short 1148 pkm × 0.000255 tCO2/pkm = 0.29274 tCO2e
  { row: 3, activity: 'Air Travel Short (km)', quantity: 1148, unit: 'km', scope: 3,
    expectedFactor: 0.000255, expectedFactorCode: 'IN-AIR-DOM-ECONOMY-2024', expectedCo2e: 0.29274 },
  // Duplicate of row 1 - should be detected
  { row: 4, activity: 'Diesel (L)', quantity: 500, unit: 'L', scope: 1, isDuplicate: true },
  // Invalid row - should be rejected
  { row: 5, activity: 'Invalid Activity Name', quantity: 100, unit: 'kg', scope: 2, isInvalid: true },
  // Scope 2: Electricity 42000 kWh × 0.000727 = 30.534 tCO2e
  { row: 6, activity: 'Electricity India Location (kWh)', quantity: 42000, unit: 'kWh', scope: 2,
    expectedFactor: 0.000727, expectedFactorCode: 'ELEC_GRID_IN_CEA_2024', expectedCo2e: 30.534 },
  // Scope 3: Air Travel Long 5000 pkm × 0.000255 = 1.275 tCO2e
  { row: 7, activity: 'Air Travel Long (km)', quantity: 5000, unit: 'km', scope: 3,
    expectedFactor: 0.000255, expectedFactorCode: 'IN-AIR-DOM-ECONOMY-2024', expectedCo2e: 1.275 },
  // Scope 1: LPG 200 kg × 2.98 kgCO2/kg = 596 kgCO2 = 0.596 tCO2e
  { row: 8, activity: 'LPG (kg)', quantity: 200, unit: 'kg', scope: 1,
    expectedFactor: 2.98, expectedFactorCode: 'FUEL_LPG_IPCC_2006', expectedCo2e: 0.596 },
];

const TOLERANCE = 0.001; // 0.1% tolerance for floating point

async function runIntegrationTest() {
  console.log('═══════════════════════════════════════════════════════════════');
  console.log('ETHERTRACK CARBON INTELLIGENCE V1 — END-TO-END INTEGRATION TEST');
  console.log('═══════════════════════════════════════════════════════════════');
  console.log('Test Org:', TEST_ORG_ID);
  console.log('Test User:', TEST_USER_ID);
  console.log('');

  let testResults = {
    csvImport: { passed: false, details: {} },
    manualEntry: { passed: false, details: {} },
    calculationVerification: { passed: false, details: {} },
    ledgerPosting: { passed: false, details: {} },
    ledgerReconciliation: { passed: false, details: {} },
    reportGeneration: { passed: false, details: {} },
    reportReconciliation: { passed: false, details: {} },
    duplicateHandling: { passed: false, details: {} },
    invalidRowHandling: { passed: false, details: {} },
  };

  try {
    // Initialize services
    console.log('[1/8] Initializing services...');
    const fileImportAdapter = new FileImportAdapter();
    await fileImportAdapter.initialize();
    console.log('    ✓ FileImportAdapter initialized');

    const manualEntryAdapter = new ManualEntryAdapter();
    await manualEntryAdapter.initialize();
    console.log('    ✓ ManualEntryAdapter initialized');

    const calculationEngine = new CalculationEngine();
    await calculationEngine.initialize();
    console.log('    ✓ CalculationEngine initialized');

    const normalizationEngine = new ActivityNormalizationEngine();
    await normalizationEngine.initialize();
    console.log('    ✓ ActivityNormalizationEngine initialized');

    // Test 1: CSV File Import
    console.log('\n[2/8] Testing CSV File Import...');
    const csvBuffer = Buffer.from(TEST_CSV);
    const importResult = await fileImportAdapter.processFile({
      fileName: 'test-emissions.csv',
      fileBuffer: csvBuffer,
      mimeType: 'text/csv',
      options: {
        organizationId: TEST_ORG_ID,
        userId: TEST_USER_ID,
        idempotencyKey: 'test-e2e-import-' + Date.now(),
        reportingPeriodId: null,
        metadata: { testRun: true }
      }
    });

    console.log(`    Import Job ID: ${importResult.jobId}`);
    console.log(`    Total Rows: ${importResult.totalRows}`);
    console.log(`    Calculated: ${importResult.calculatedRows}`);
    console.log(`    Failed: ${importResult.failedRows}`);
    console.log(`    Rejected: ${importResult.rejectedRows}`);
    console.log(`    Review Required: ${importResult.reviewRequiredRows}`);
    console.log(`    Warnings: ${importResult.warningRows}`);

    testResults.csvImport = {
      passed: importResult.calculatedRows >= 6, // 8 rows - 1 invalid - 1 duplicate = 6 valid
      details: {
        totalRows: importResult.totalRows,
        calculatedRows: importResult.calculatedRows,
        failedRows: importResult.failedRows,
        rejectedRows: importResult.rejectedRows,
        reviewRequiredRows: importResult.reviewRequiredRows,
        warningRows: importResult.warningRows,
        jobId: importResult.jobId
      }
    };

    // Test 2: Verify calculated rows match expectations
    console.log('\n[3/8] Verifying Calculations Against Independent Expected Values...');
    let calculationErrors = 0;
    let calculationMatches = 0;
    
    for (const rowResult of importResult.rowResults) {
      if (rowResult.status === 'CALCULATED') {
        const expected = EXPECTED_CALCULATIONS.find(e => e.row === rowResult.rowNumber);
        if (expected && expected.expectedCo2e) {
          // Get calculation from the calculation engine
          const calcResult = rowResult.calculationId 
            ? await pool.query('SELECT * FROM emission_calculations WHERE calculation_id = $1', [rowResult.calculationId])
            : null;

          if (calcResult && calcResult.rows.length > 0) {
            const storedCo2e = parseFloat(calcResult.rows[0].co2e);
            const diff = Math.abs(storedCo2e - expected.expectedCo2e);
            const pctDiff = diff / expected.expectedCo2e;
            
            console.log(`    Row ${rowResult.rowNumber}: ${expected.activity}`);
            console.log(`      Expected: ${expected.expectedCo2e.toFixed(6)} tCO2e`);
            console.log(`      Actual:   ${storedCo2e.toFixed(6)} tCO2e`);
            console.log(`      Factor:   Expected ${expected.expectedFactorCode} vs Actual ${calcResult.rows[0].factor_code}`);
            
            if (pctDiff < TOLERANCE && calcResult.rows[0].factor_code === expected.expectedFactorCode) {
              console.log(`      ✓ MATCH`);
              calculationMatches++;
            } else {
              console.log(`      ✗ MISMATCH (diff: ${(pctDiff*100).toFixed(2)}%)`);
              calculationErrors++;
            }
          }
        }
      }
    }

    testResults.calculationVerification = {
      passed: calculationErrors === 0 && calculationMatches >= 6,
      details: { matches: calculationMatches, errors: calculationErrors }
    };

    // Test 3: Check duplicate handling
    console.log('\n[4/8] Checking Duplicate Handling...');
    const duplicateRows = importResult.rowResults.filter(r => 
      r.errors.some(e => e.code === 'DUPLICATE_RECORD' || e.code === 'DUPLICATE_SUSPECTED')
    );
    console.log(`    Rows flagged as duplicate: ${duplicateRows.length}`);
    testResults.duplicateHandling = {
      passed: duplicateRows.length >= 1,
      details: { duplicateCount: duplicateRows.length }
    };

    // Test 4: Check invalid row handling
    console.log('\n[5/8] Checking Invalid Row Handling...');
    const rejectedRows = importResult.rowResults.filter(r => r.status === 'REJECTED');
    console.log(`    Rows rejected: ${rejectedRows.length}`);
    rejectedRows.forEach(r => {
      console.log(`      Row ${r.rowNumber}: ${r.errors.map(e => e.message).join(', ')}`);
    });
    testResults.invalidRowHandling = {
      passed: rejectedRows.length >= 1,
      details: { rejectedCount: rejectedRows.length }
    };

    // Test 5: Verify GHG Ledger Posting
    console.log('\n[6/8] Verifying GHG Ledger Posting...');
    const ledgerEntries = await pool.query(`
      SELECT * FROM ghg_ledger 
      WHERE organization_id = $1 
      AND activity_date >= '2024-01-01' 
      AND activity_date <= '2024-12-31'
      AND state = 'POSTED'
      ORDER BY activity_date, canonical_activity_type
    `, [TEST_ORG_ID]);

    console.log(`    Ledger entries posted: ${ledgerEntries.rows.length}`);
    
    let ledgerMatches = 0;
    let ledgerTotalCo2e = new Decimal(0);
    let scope1Total = new Decimal(0);
    let scope2Total = new Decimal(0);
    let scope3Total = new Decimal(0);

    for (const entry of ledgerEntries.rows) {
      const co2e = new Decimal(entry.co2e);
      ledgerTotalCo2e = ledgerTotalCo2e.plus(co2e);
      
      if (entry.ghg_scope === 1) scope1Total = scope1Total.plus(co2e);
      else if (entry.ghg_scope === 2) scope2Total = scope2Total.plus(co2e);
      else if (entry.ghg_scope === 3) scope3Total = scope3Total.plus(co2e);

      // Verify against expected
      const expected = EXPECTED_CALCULATIONS.find(e => 
        e.activity === entry.canonical_activity_type && 
        e.scope === entry.ghg_scope
      );
      
      if (expected && expected.expectedCo2e) {
        const diff = Math.abs(entry.co2e - expected.expectedCo2e);
        const pctDiff = diff / expected.expectedCo2e;
        if (pctDiff < TOLERANCE) ledgerMatches++;
      }
    }

    console.log(`    Scope 1 Total: ${scope1Total.toFixed(6)} tCO2e`);
    console.log(`    Scope 2 Total: ${scope2Total.toFixed(6)} tCO2e`);
    console.log(`    Scope 3 Total: ${scope3Total.toFixed(6)} tCO2e`);
    console.log(`    Grand Total:   ${ledgerTotalCo2e.toFixed(6)} tCO2e`);
    console.log(`    Entries matching expected: ${ledgerMatches}/${ledgerEntries.rows.length}`);

    testResults.ledgerPosting = {
      passed: ledgerEntries.rows.length >= 6,
      details: {
        entryCount: ledgerEntries.rows.length,
        scope1Total: scope1Total.toString(),
        scope2Total: scope2Total.toString(),
        scope3Total: scope3Total.toString(),
        grandTotal: ledgerTotalCo2e.toString(),
        matchingExpected: ledgerMatches
      }
    };

    // Test 6: Ledger Reconciliation
    console.log('\n[7/8] Running Ledger Reconciliation...');
    const reconciliation = await pool.query(`
      SELECT 
        (SELECT COUNT(*) FROM emission_calculations WHERE status = 'SUCCESS') AS calculations_total,
        (SELECT COUNT(*) FROM ghg_ledger WHERE state = 'POSTED') AS ledger_entries_total,
        (SELECT COUNT(*) FROM emission_calculations ec 
         WHERE ec.status = 'SUCCESS' 
           AND NOT EXISTS (SELECT 1 FROM ghg_ledger gl WHERE gl.calculation_id = ec.calculation_id AND gl.state = 'POSTED')
        ) AS unposted_calculations,
        (SELECT COUNT(*) FROM ghg_ledger gl 
         WHERE gl.state = 'POSTED' 
           AND NOT EXISTS (SELECT 1 FROM emission_calculations ec WHERE ec.calculation_id = gl.calculation_id AND ec.status = 'SUCCESS')
        ) AS orphaned_ledger_entries
    `);

    const rec = reconciliation.rows[0];
    console.log(`    Calculations (SUCCESS): ${rec.calculations_total}`);
    console.log(`    Ledger Entries (POSTED): ${rec.ledger_entries_total}`);
    console.log(`    Unposted Calculations: ${rec.unposted_calculations}`);
    console.log(`    Orphaned Ledger Entries: ${rec.orphaned_ledger_entries}`);

    testResults.ledgerReconciliation = {
      passed: rec.unposted_calculations === '0' && rec.orphaned_ledger_entries === '0',
      details: rec
    };

    // Test 7: Report Generation (skip for now - requires server)
    console.log('\n[8/8] Testing Report Generation...');
    const reportTypes = ['ghg-protocol', 'brsr', 'cdp', 'tcfd', 'gri'];
    const reportResults = {};

    for (const reportType of reportTypes) {
      try {
        console.log(`    Generating ${reportType} report...`);
        // This would require the full backend server running
        reportResults[reportType] = { status: 'SKIPPED - requires server', generated: false };
      } catch (e) {
        reportResults[reportType] = { status: 'ERROR', error: e.message, generated: false };
      }
    }

    testResults.reportGeneration = {
      passed: false, // Will pass when server is running
      details: reportResults
    };

    // Summary
    console.log('\n═══════════════════════════════════════════════════════════════');
    console.log('TEST SUMMARY');
    console.log('═══════════════════════════════════════════════════════════════');
    
    const passed = Object.values(testResults).filter(t => t.passed).length;
    const total = Object.keys(testResults).length;
    
    for (const [name, result] of Object.entries(testResults)) {
      const status = result.passed ? '✓ PASS' : '✗ FAIL';
      console.log(`  ${status} - ${name}`);
    }
    
    console.log(`\nOverall: ${passed}/${total} tests passed`);
    
    if (passed === total) {
      console.log('\n🎉 ALL TESTS PASSED - MVP WORKFLOW VERIFIED');
      process.exit(0);
    } else {
      console.log('\n❌ SOME TESTS FAILED - REVIEW REQUIRED');
      process.exit(1);
    }

  } catch (error) {
    console.error('\n❌ TEST FAILED WITH ERROR:', error);
    console.error(error.stack);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

runIntegrationTest();