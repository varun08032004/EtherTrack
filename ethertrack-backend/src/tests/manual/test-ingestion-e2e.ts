import { hybridIngestionRouter } from '../services/ingestion/hybridRouter';
import { RoutingContext } from '../services/ingestion/hybridRouter';
import { safeQuery as query } from '../../db/pool';

interface E2ETestResult {
  fixtureId: string;
  success: boolean;
  route: string;
  candidateCreated: boolean;
  normalized: boolean;
  calculated: boolean;
  persisted: boolean;
  provenanceComplete: boolean;
  latencyMs: number;
  errors: string[];
  warnings: string[];
}

async function runE2ETest() {
  console.log('[Ingestion E2E] Starting end-to-end ingestion test...\n');

  // Initialize router
  await hybridIngestionRouter.initialize();

  // Test fixtures covering various scenarios
  const fixtures = [
    {
      id: 'e2e-1-electricity-structured',
      name: 'Structured Electricity Bill (CSV-like)',
      sourceType: 'CSV',
      rawData: {
        activityType: 'GRID_ELECTRICITY',
        quantity: 2500,
        unit: 'kWh',
        activityDate: '2024-08-15',
        scope: 2,
        category: 'Purchased Electricity',
        facilityId: 'fac-001',
        geography: 'IN',
        sector: 'Manufacturing',
      },
      expectedRoute: 'deterministic',
    },
    {
      id: 'e2e-2-fuel-invoice-text',
      name: 'Fuel Invoice with Text Description',
      sourceType: 'AI_DOCUMENT',
      rawData: {
        description: 'HSD purchased for DG set - 2,400 L from IOCL',
        supplier: 'IOCL',
        quantity: 2400,
        unit: 'L',
        activityDate: '2024-08-15',
        documentType: 'FUEL_INVOICE',
        geography: 'IN',
      },
      expectedRoute: 'ml',
    },
    {
      id: 'e2e-3-ambiguous-natural-language',
      name: 'Ambiguous Natural Language Description',
      sourceType: 'NATURAL_LANGUAGE',
      rawData: {
        description: 'We used about 5000 units of power last month at the Mumbai factory, plus some diesel for the backup generator',
        documentType: 'UNKNOWN',
        geography: 'IN',
      },
      expectedRoute: 'llm',
    },
    {
      id: 'e2e-4-complex-multi-activity',
      name: 'Complex Multi-Activity Document',
      sourceType: 'AI_DOCUMENT',
      rawData: {
        description: 'Invoice from GAIL: 10,000 SCM natural gas for boiler + 500 kg LPG for canteen + 2,000 kWh electricity from grid',
        supplier: 'GAIL',
        documentType: 'MULTI_ACTIVITY_DOCUMENT',
        geography: 'IN',
      },
      expectedRoute: 'llm',
    },
    {
      id: 'e2e-5-indian-terminology',
      name: 'Indian Terminology Test',
      sourceType: 'AI_DOCUMENT',
      rawData: {
        description: 'MSEDCL bill: Consumer 1234567890, Meter 9876543210, Consumption 2500 units, Billing Aug 2024, GSTIN 27AAACT1234A1Z5',
        supplier: 'MSEDCL',
        documentType: 'ELECTRICITY_BILL',
        geography: 'IN',
      },
      expectedRoute: 'deterministic',
    },
  ];

  const results: E2ETestResult[] = [];

  for (const fixture of fixtures) {
    console.log(`\n[Ingestion E2E] Testing: ${fixture.name} (${fixture.id})`);
    console.log(`  Expected route: ${fixture.expectedRoute}`);

    const context: RoutingContext = {
      organizationId: 'test-org-e2e',
      userId: 'test-user-e2e',
      documentType: fixture.rawData.documentType,
      sourceType: fixture.sourceType,
      rawData: fixture.rawData,
    };

    const startTime = Date.now();
    const errors: string[] = [];
    const warnings: string[] = [];

    try {
      const result = await hybridIngestionRouter.processRecord(context);

      const latencyMs = Date.now() - startTime;
      const success = result.success;
      const route = result.routingDecision.route;

      // Verify candidate
      const candidateCreated = !!result.candidate;
      let normalized = false;
      let calculated = false;
      let persisted = false;
      let provenanceComplete = false;

      if (result.candidate) {
        // Check if candidate has all required fields
        const candidate = result.candidate;
        const hasRequired = candidate.fields.activityType && candidate.fields.quantity && candidate.fields.unit && candidate.fields.activityDate;
        normalized = hasRequired;

        // Check calculation
        calculated = !!result.calculation;

        // Check persistence (would be done by ingestion engine in real flow)
        // For this test, we verify the calculation hash exists
        persisted = !!result.calculationHash;

        // Check provenance
        provenanceComplete = !!result.inputHash && !!result.calculationHash;
      }

      // Verify route matches expected (allow fallback)
      const routeMatches = route === fixture.expectedRoute || 
        (fixture.expectedRoute === 'ml' && route === 'hybrid') ||
        (fixture.expectedRoute === 'llm' && route === 'hybrid');

      if (!routeMatches) {
        warnings.push(`Route mismatch: expected ${fixture.expectedRoute}, got ${route}`);
      }

      // Verify authoritative CO2e protection
      if (result.candidate?.fields) {
        const forbidden = ['emissionFactor', 'factorVersion', 'canonicalCO2e', 'calculationHash'];
        for (const field of forbidden) {
          if (result.candidate.fields[field]) {
            errors.push(`Authoritative field ${field} present in candidate`);
          }
        }
      }

      // Verify calculation engine version is present
      if (result.calculation && !result.calculation.provenance?.engine?.engineVersion) {
        warnings.push('Calculation missing engine version in provenance');
      }

      // Verify factor version pinning
      if (result.calculation && !result.calculation.factorVersionId) {
        warnings.push('Calculation missing factor version ID');
      }

      results.push({
        fixtureId: fixture.id,
        success,
        route,
        candidateCreated,
        normalized,
        calculated,
        persisted,
        provenanceComplete,
        latencyMs,
        errors,
        warnings,
      });

      console.log(`  Result: ${success ? '✅ PASS' : '❌ FAIL'}`);
      console.log(`  Route: ${route} (expected: ${fixture.expectedRoute}) ${routeMatches ? '✅' : '⚠️'}`);
      console.log(`  Latency: ${latencyMs}ms`);
      console.log(`  Candidate: ${candidateCreated ? '✅' : '❌'}`);
      console.log(`  Normalized: ${normalized ? '✅' : '❌'}`);
      console.log(`  Calculated: ${calculated ? '✅' : '❌'}`);
      console.log(`  Provenance: ${provenanceComplete ? '✅' : '❌'}`);

      if (errors.length > 0) {
        console.log(`  Errors: ${errors.join(', ')}`);
      }
      if (warnings.length > 0) {
        console.log(`  Warnings: ${warnings.join(', ')}`);
      }

    } catch (error) {
      console.log(`  Result: ❌ ERROR - ${error instanceof Error ? error.message : String(error)}`);
      results.push({
        fixtureId: fixture.id,
        success: false,
        route: 'error',
        candidateCreated: false,
        normalized: false,
        calculated: false,
        persisted: false,
        provenanceComplete: false,
        latencyMs: Date.now() - startTime,
        errors: [error instanceof Error ? error.message : String(error)],
        warnings: [],
      });
    }
  }

  // Summary
  console.log('\n' + '='.repeat(60));
  console.log('[Ingestion E2E] SUMMARY');
  console.log('='.repeat(60));

  const passed = results.filter(r => r.success && r.errors.length === 0).length;
  const total = results.length;

  console.log(`Tests: ${passed}/${total} passed`);
  console.log('\nDetailed Results:');
  for (const r of results) {
    const status = r.success && r.errors.length === 0 ? '✅' : '❌';
    console.log(`  ${status} ${r.fixtureId}: route=${r.route}, latency=${r.latencyMs}ms, cand=${r.candidateCreated}, norm=${r.normalized}, calc=${r.calculated}, prov=${r.provenanceComplete}`);
    if (r.errors.length > 0) console.log(`     Errors: ${r.errors.join(', ')}`);
    if (r.warnings.length > 0) console.log(`     Warnings: ${r.warnings.join(', ')}`);
  }

  // Persist results
  for (const r of results) {
    await query(
      `INSERT INTO ingestion_e2e_results (fixture_id, success, route, candidate_created, normalized, calculated, persisted, provenance_complete, latency_ms, errors, warnings, timestamp)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        r.fixtureId,
        r.success && r.errors.length === 0,
        r.route,
        r.candidateCreated,
        r.normalized,
        r.calculated,
        r.persisted,
        r.provenanceComplete,
        r.latencyMs,
        JSON.stringify(r.errors),
        JSON.stringify(r.warnings),
        new Date().toISOString(),
      ]
    );
  }

  console.log('\n[Ingestion E2E] Results persisted to database.');

  if (passed === total) {
    console.log('[Ingestion E2E] ✅ ALL TESTS PASSED');
    process.exit(0);
  } else {
    console.log('[Ingestion E2E] ❌ SOME TESTS FAILED');
    process.exit(1);
  }
}

runE2ETest().catch(err => {
  console.error('[Ingestion E2E] Fatal error:', err);
  process.exit(1);
});