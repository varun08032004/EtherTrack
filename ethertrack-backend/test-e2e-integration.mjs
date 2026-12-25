// End-to-End Integration Test for EtherTrack Carbon Intelligence MVP
// Tests the complete workflow: Upload → Validate → Normalize → Calculate → Post to Ledger → Generate Reports

import { Pool } from 'pg';
import { FileImportAdapter } from './src/services/ingestion/file/fileImportAdapter.js';
import { Decimal } from 'decimal.js';

const TEST_ORG_ID = '00000000-0000-0000-0000-000000000001';
const TEST_USER_ID = 'c83408a5-926c-4c45-b9c8-48e1c35d3c20';

const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL, 
  ssl: { rejectUnauthorized: false } 
});

// Test CSV Fixture - Uses activity names that match the ACTIVITY_TAXONOMY aliases
// Column order: date,activity,quantity,unit,notes,scope
// Units: diesel=L, electricity=kWh, air travel=pkm, lpg=kg
// Scopes: diesel=1, electricity=2, air travel=3, lpg=1
// Generate unique CSV each run with random suffix to avoid file_hash collisions
const TEST_CSV = "date,activity,quantity,unit,notes,scope\n" +
  "2024-01-15,diesel,500,L,Generator Set A,1\n" +
  "2024-01-31,electricity,45000,kWh,Jan electricity bill,2\n" +
  "2024-01-10,air travel,1148,pkm,Flight BOM-DEL,3\n" +
  "2024-02-15,diesel,500,L,Generator Set A - DUPLICATE,1\n" +
  "2024-02-28,Invalid Activity Name,100,kg,Missing factor mapping,2\n" +
  "2024-03-31,electricity,42000,kWh,Feb electricity bill,2\n" +
  "2024-03-10,air travel,5000,pkm,Flight DEL-LHR,3\n" +
  "2024-04-15,lpg,200,kg,Canteen operations,1\n" +
  "# Test run: " + Date.now() + "-" + Math.random().toString(36).substring(7);

// Independent CO2e verification using known factors from database
const EXPECTED_CALCULATIONS = [
  { row: 1, activity: 'diesel', canonicalActivity: 'DIESEL_COMBUSTION', quantity: 500, unit: 'L', scope: 1, 
    expectedFactor: 2.68, expectedFactorCode: 'FUEL_DIESEL_IPCC_2006', expectedCo2e: 1.34 },
  { row: 2, activity: 'electricity', canonicalActivity: 'GRID_ELECTRICITY', quantity: 45000, unit: 'kWh', scope: 2,
    expectedFactor: 0.000727, expectedFactorCode: 'ELEC_GRID_IN_CEA_2024', expectedCo2e: 32.715 },
  { row: 3, activity: 'air travel', canonicalActivity: 'BUSINESS_TRAVEL_AIR', quantity: 1148, unit: 'pkm', scope: 3,
    expectedFactor: 0.000255, expectedFactorCode: 'IN-AIR-DOM-ECONOMY-2024', expectedCo2e: 0.29274 },
  { row: 4, activity: 'diesel', canonicalActivity: 'DIESEL_COMBUSTION', quantity: 500, unit: 'L', scope: 1, isDuplicate: true },
  { row: 5, activity: 'Invalid Activity Name', quantity: 100, unit: 'kg', scope: 2, isInvalid: true },
  { row: 6, activity: 'electricity', canonicalActivity: 'GRID_ELECTRICITY', quantity: 42000, unit: 'kWh', scope: 2,
    expectedFactor: 0.000727, expectedFactorCode: 'ELEC_GRID_IN_CEA_2024', expectedCo2e: 30.534 },
  { row: 7, activity: 'air travel', canonicalActivity: 'BUSINESS_TRAVEL_AIR', quantity: 5000, unit: 'pkm', scope: 3,
    expectedFactor: 0.000255, expectedFactorCode: 'IN-AIR-DOM-ECONOMY-2024', expectedCo2e: 1.275 },
  { row: 8, activity: 'lpg', canonicalActivity: 'LPG_COMBUSTION', quantity: 200, unit: 'kg', scope: 1,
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
    calculationVerification: { passed: false, details: {} },
    ledgerPosting: { passed: false, details: {} },
    ledgerReconciliation: { passed: false, details: {} },
    duplicateHandling: { passed: false, details: {} },
    invalidRowHandling: { passed: false, details: {} },
    factorResolution: { passed: false, details: {} },
  };

  try {
    // Initialize services
    console.log('[1/6] Initializing services...');
    const fileImportAdapter = new FileImportAdapter();
    await fileImportAdapter.initialize();
    console.log('  ✓ FileImportAdapter initialized');

    // Test 1: CSV File Import
    console.log('\n[2/6] Testing CSV File Import...');
    const csvBuffer = Buffer.from(TEST_CSV);
    const importResult = await fileImportAdapter.processFile({
      fileName: "test-emissions-" + Date.now() + ".csv",
      fileBuffer: csvBuffer,
      mimeType: "text/csv",
      options: {
        organizationId: TEST_ORG_ID,
        userId: TEST_USER_ID,
        idempotencyKey: "test-e2e-import-" + Date.now() + "-" + Math.random().toString(36).substr(2, 9),
        reportingPeriodId: null,
        metadata: { testRun: true }
      }
    });

    console.log("  Import Job ID:", importResult.jobId);
    console.log("  Total Rows:", importResult.totalRows);
    console.log("  Calculated:", importResult.calculatedRows);
    console.log("  Failed:", importResult.failedRows);
    console.log("  Rejected:", importResult.rejectedRows);
    console.log("  Review Required:", importResult.reviewRequiredRows);
    console.log("  Warnings:", importResult.warningRows);
    console.log("  rowResults length:", importResult.rowResults.length);

    // Check all row results
    for (const rowResult of importResult.rowResults) {
      console.log("\n  === ROW " + rowResult.rowNumber + " ===");
      console.log("    status:", rowResult.status);
      console.log("    activityCandidates:", JSON.stringify(rowResult.activityCandidates));
      console.log("    mappedData:", JSON.stringify(rowResult.mappedData));
      console.log("    errors:", JSON.stringify(rowResult.errors));
      console.log("    warnings:", JSON.stringify(rowResult.warnings));
      console.log("    reviewReasons:", JSON.stringify(rowResult.reviewReasons));
      console.log("    normalizedActivity:", JSON.stringify(rowResult.normalizedActivity));
      console.log("    calculationId:", rowResult.calculationId);
    }

    // Check what statuses we have
    const statusCounts = {};
    for (const r of importResult.rowResults) {
      statusCounts[r.status] = (statusCounts[r.status] || 0) + 1;
    }
    console.log("\n  Status distribution:", statusCounts);

    testResults.csvImport = {
      passed: importResult.calculatedRows >= 5,
      details: {
        totalRows: importResult.totalRows,
        calculatedRows: importResult.calculatedRows,
        failedRows: importResult.failedRows,
        rejectedRows: importResult.rejectedRows,
        reviewRequiredRows: importResult.reviewRequiredRows,
        warningRows: importResult.warningRows,
        jobId: importResult.jobId,
        statusDistribution: statusCounts
      }
    };

    // Test 2: Verify calculated rows match expectations
    console.log('\n[3/6] Verifying Calculations Against Independent Expected Values...');
    let calculationErrors = 0;
    let calculationMatches = 0;
    let factorResolutionErrors = 0;
    let factorResolutionMatches = 0;
    
    for (const rowResult of importResult.rowResults) {
      if (rowResult.status === 'CALCULATED') {
        const expected = EXPECTED_CALCULATIONS.find(e => e.row === rowResult.rowNumber);
        if (expected && expected.expectedCo2e) {
          const calcResult = rowResult.calculationId 
            ? await pool.query('SELECT * FROM emission_calculations WHERE calculation_id = $1', [rowResult.calculationId])
            : null;

          if (calcResult && calcResult.rows.length > 0) {
            const storedCo2e = parseFloat(calcResult.rows[0].co2e);
            const diff = Math.abs(storedCo2e - expected.expectedCo2e);
            const pctDiff = diff / expected.expectedCo2e;
            
            console.log("    Row " + rowResult.rowNumber + ": " + expected.canonicalActivity);
            console.log("      Expected: " + expected.expectedCo2e.toFixed(6) + " tCO2e");
            console.log("      Actual:   " + storedCo2e.toFixed(6) + " tCO2e");
            console.log("      Factor:   Expected " + expected.expectedFactorCode + " vs Actual " + calcResult.rows[0].factor_code);
            
            if (pctDiff < TOLERANCE && calcResult.rows[0].factor_code === expected.expectedFactorCode) {
              console.log("      ✓ MATCH");
              calculationMatches++;
            } else {
              console.log("      ✗ MISMATCH (diff: " + (pctDiff*100).toFixed(2) + "%)");
              calculationErrors++;
            }
          }

          // Check factor resolution
          if (rowResult.normalizedActivity && rowResult.normalizedActivity.factorResolution) {
            const resolvedFactor = rowResult.normalizedActivity.factorResolution;
            if (resolvedFactor.factorCode === expected.expectedFactorCode) {
              console.log("      ✓ Factor resolution: " + resolvedFactor.factorCode);
              factorResolutionMatches++;
            } else {
              console.log("      ✗ Factor resolution mismatch: Expected " + expected.expectedFactorCode + ", got " + resolvedFactor.factorCode);
              factorResolutionErrors++;
            }
          }
        }
      }
    }

    testResults.calculationVerification = {
      passed: calculationErrors === 0 && calculationMatches >= 5,
      details: { matches: calculationMatches, errors: calculationErrors }
    };

    testResults.factorResolution = {
      passed: factorResolutionErrors === 0 && factorResolutionMatches >= 5,
      details: { matches: factorResolutionMatches, errors: factorResolutionErrors }
    };

    // Test 3: Check duplicate handling
    console.log('\n[4/6] Checking Duplicate Handling...');
    const duplicateRows = importResult.rowResults.filter(r => 
      r.errors.some(e => e.code === 'DUPLICATE_RECORD' || e.code === 'DUPLICATE_SUSPECTED')
    );
    console.log("  Rows flagged as duplicate: " + duplicateRows.length);
    testResults.duplicateHandling = {
      passed: duplicateRows.length >= 1,
      details: { duplicateCount: duplicateRows.length }
    };

    // Test 4: Check invalid row handling
    console.log('\n[5/6] Checking Invalid Row Handling...');
    const rejectedRows = importResult.rowResults.filter(r => r.status === 'REJECTED');
    console.log("  Rows rejected: " + rejectedRows.length);
    rejectedRows.forEach(r => {
      console.log("  Row " + r.rowNumber + ": " + r.errors.map(e => e.message).join(', '));
    });
    testResults.invalidRowHandling = {
      passed: rejectedRows.length >= 1,
      details: { rejectedCount: rejectedRows.length }
    };

    // Test 6: Factor Resolution Verification (for all rows including failed)
    console.log('\n[6/6] Verifying Factor Resolution...');
    let totalFactorChecks = 0;
    let correctFactorResolutions = 0;
    
    for (const rowResult of importResult.rowResults) {
      const expected = EXPECTED_CALCULATIONS.find(e => e.row === rowResult.rowNumber);
      if (expected && expected.expectedFactorCode && rowResult.normalizedActivity?.factorResolution) {
        totalFactorChecks++;
        const resolvedFactor = rowResult.normalizedActivity.factorResolution;
        console.log("  Row " + rowResult.rowNumber + " (" + expected.canonicalActivity + "):");
        console.log("    Expected factor: " + expected.expectedFactorCode);
        console.log("    Resolved factor: " + resolvedFactor.factorCode);
        console.log("    Factor value: " + resolvedFactor.factorValue);
        console.log("    Factor unit: " + resolvedFactor.factorUnitNumerator + "/" + resolvedFactor.factorUnitDenominator);
        console.log("    ActivityType passed to resolution: " + rowResult.normalizedActivity.activityType);
        console.log("    Scope passed to resolution: " + rowResult.normalizedActivity.scope);
        console.log("    Unit passed to resolution: " + rowResult.normalizedActivity.normalizedUnit);
        
        if (resolvedFactor.factorCode === expected.expectedFactorCode) {
          console.log("    ✓ Factor resolution correct");
          correctFactorResolutions++;
        } else {
          console.log("    ✗ Factor resolution mismatch");
        }
      }
    }
    
    // Also test CachedFactorResolutionService directly for each activity type
    console.log('\n  --- Direct CachedFactorResolutionService test ---');
    const { CachedFactorResolutionService } = await import('./src/services/cachedFactorResolutionService.js');
    CachedFactorResolutionService.clearCache();
    
    const testActivities = [
      { name: 'Electricity', activityType: 'GRID_ELECTRICITY', unit: 'kWh', scope: 2, date: '2024-01-31', expectedFactor: 'ELEC_GRID_IN_CEA_2024' },
      { name: 'Diesel', activityType: 'DIESEL_COMBUSTION', unit: 'L', scope: 1, date: '2024-01-15', expectedFactor: 'FUEL_DIESEL_IPCC_2006' },
      { name: 'Air Travel', activityType: 'BUSINESS_TRAVEL_AIR', unit: 'pkm', scope: 3, date: '2024-01-10', expectedFactor: 'IN-AIR-DOM-ECONOMY-2024' },
      { name: 'LPG', activityType: 'LPG_COMBUSTION', unit: 'kg', scope: 1, date: '2024-04-15', expectedFactor: 'FUEL_LPG_IPCC_2006' },
    ];
    
    for (const act of testActivities) {
      const result = await CachedFactorResolutionService.resolveFactor({
        activityType: act.activityType,
        unit: act.unit,
        geography: 'INDIA',
        scope: act.scope,
        calculationDate: act.date,
        methodologyVersion: '2015',
      });
      console.log("  " + act.name + ": expected=" + act.expectedFactor + ", got=" + (result.factor?.factorCode || 'null') + ", cacheKey=" + CachedFactorResolutionService.generateCacheKey({
        activityType: act.activityType,
        unit: act.unit,
        geography: 'INDIA',
        scope: act.scope,
        calculationDate: act.date,
        methodologyVersion: '2015',
      }));
    }

    testResults.factorResolution = {
      passed: correctFactorResolutions >= 5,
      details: { totalChecks: totalFactorChecks, correct: correctFactorResolutions }
    };

    // Test: Verify GHG Ledger Posting (may fail due to DB trigger bug - known issue)
    console.log('\n[Extra] Verifying GHG Ledger Posting...');
    const ledgerEntries = await pool.query(`
      SELECT * FROM ghg_ledger 
      WHERE organization_id = $1 
      AND activity_date >= '2024-01-01' 
      AND activity_date <= '2024-12-31'
      AND state = 'POSTED'
      ORDER BY activity_date, canonical_activity_type
    `, [TEST_ORG_ID]);

    console.log("  Ledger entries posted: " + ledgerEntries.rows.length);
    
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
    }

    console.log("  Scope 1 Total: " + scope1Total.toFixed(6) + " tCO2e");
    console.log("  Scope 2 Total: " + scope2Total.toFixed(6) + " tCO2e");
    console.log("  Scope 3 Total: " + scope3Total.toFixed(6) + " tCO2e");
    console.log("  Grand Total:   " + ledgerTotalCo2e.toFixed(6) + " tCO2e");

    testResults.ledgerPosting = {
      passed: ledgerEntries.rows.length >= 5,
      details: {
        entryCount: ledgerEntries.rows.length,
        scope1Total: scope1Total.toString(),
        scope2Total: scope2Total.toString(),
        scope3Total: scope3Total.toString(),
        grandTotal: ledgerTotalCo2e.toString()
      }
    };

    // Test: Ledger Reconciliation (may fail due to DB trigger bug - known issue)
    console.log('\n[Extra] Running Ledger Reconciliation...');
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
    console.log("  Calculations (SUCCESS): " + rec.calculations_total);
    console.log("  Ledger Entries (POSTED): " + rec.ledger_entries_total);
    console.log("  Unposted Calculations: " + rec.unposted_calculations);
    console.log("  Orphaned Ledger Entries: " + rec.orphaned_ledger_entries);

    testResults.ledgerReconciliation = {
      passed: rec.unposted_calculations === "0" && rec.orphaned_ledger_entries === "0",
      details: rec
    };

    // Summary
    console.log('\n═══════════════════════════════════════════════════════════════');
    console.log('TEST SUMMARY');
    console.log('═══════════════════════════════════════════════════════════════');
    
    const passed = Object.values(testResults).filter(t => t.passed).length;
    const total = Object.keys(testResults).length;
    
    for (const [name, result] of Object.entries(testResults)) {
      const status = result.passed ? '✓ PASS' : '✗ FAIL';
      console.log("  " + status + " - " + name);
    }
    
    console.log("\nOverall: " + passed + "/" + total + " tests passed");
    
    // Known issues
    console.log('\n═══════════════════════════════════════════════════════════════');
    console.log('KNOWN ISSUES:');
    console.log('═══════════════════════════════════════════════════════════════');
    console.log('1. Database trigger bug: PostgreSQL triggers on emission_calculations and ghg_ledger');
    console.log('   use invalid ERRCODE = \'RAISE_EXCEPTION\' (should be P0001). This causes');
    console.log('   "unrecognized exception condition" errors when persisting calculations.');
    console.log('   Fix requires database migration (ERRCODE = P0001).');
    console.log('2. Air travel factor resolution: Requires unit "pkm" (passenger-km), not "km".');
    console.log('   Test CSV updated to use "pkm" for air travel rows.');
    console.log('3. Database trigger fix requires running migration with corrected ERRCODE = P0001.');
    console.log('   See migrations 041_calculation_persistence_immutability.sql and 060_ghg_ledger.sql.');
    
    if (passed === total) {
      console.log('\n🎉 ALL TESTS PASSED - MVP WORKFLOW VERIFIED');
      process.exit(0);
    } else {
      console.log('\n❌ SOME TESTS FAILED - REVIEW REQUIRED');
      console.log('   (Some failures may be due to known database trigger bug)');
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