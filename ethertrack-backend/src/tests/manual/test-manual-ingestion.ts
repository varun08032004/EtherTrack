import { ManualEntryAdapter } from '../../services/ingestion/manualEntryAdapter';
import { CalculationEngine } from '../../services/calculationEngine';
import { IngestionEngine } from '../../services/ingestion/ingestionEngine';
import { ActivityNormalizationEngine } from '../../services/activityNormalizationService';
import { Decimal } from 'decimal.js';

async function runTests() {
  console.log('=== Manual Entry Ingestion Tests ===\n');
  
  const adapter = new ManualEntryAdapter();
  await adapter.initialize();
  
  const engine = new CalculationEngine();
  await engine.initialize();
  
  let passed = 0;
  let failed = 0;
  
  const assert = (condition: boolean, message: string) => {
    if (condition) {
      console.log(`✅ ${message}`);
      passed++;
    } else {
      console.log(`❌ ${message}`);
      failed++;
    }
  };
  
  const assertEqual = (actual: any, expected: any, message: string) => {
    const match = JSON.stringify(actual) === JSON.stringify(expected);
    if (match) {
      console.log(`✅ ${message}`);
      passed++;
    } else {
      console.log(`❌ ${message}`);
      console.log(`   Expected: ${JSON.stringify(expected)}`);
      console.log(`   Actual:   ${JSON.stringify(actual)}`);
      failed++;
    }
  };
  
  // Test 1: Adapter instantiation
  const testAdapter = new ManualEntryAdapter();
  await testAdapter.initialize();
  assert(testAdapter !== null, 'ManualEntryAdapter: instantiation');
  
  // Test 2: Create ingestion request from legacy payload
  const legacyPayload = {
    date: '2024-01-15',
    activity: 'Electricity',
    quantity: 1000,
    unit: 'kWh',
    scope: 2,
    category: 'Purchased Electricity',
    co2e: 0.727
  };
  
  const context = {
    userId: 'test-user-001',
    organizationId: 'test-org-001',
    requestedBy: 'test-user-001',
    idempotencyKey: 'test-key-001',
    reportingPeriodId: 'period-001'
  };
  
  const request = testAdapter.createIngestionRequest(legacyPayload, context);
  assert(request.sourceType === 'MANUAL', 'Create request: sourceType is MANUAL');
  assert(request.organizationId === context.organizationId, 'Create request: organizationId preserved');
  assert(request.idempotencyKey === context.idempotencyKey, 'Create request: idempotencyKey preserved');
  assert(request.payload.rawPayload === legacyPayload, 'Create request: rawPayload preserves original');
  assert(request.metadata?.sourceSystem === 'manual-entry', 'Create request: metadata sourceSystem set');
  assert(request.metadata?.legacyRoute === '/api/emissions/log', 'Create request: metadata legacyRoute set');
  
  // Test 3: Map legacy payload with various field aliases
  const legacyWithAliases = {
    activityType: 'Diesel',
    amount: 500,
    units: 'L',
    emissionDate: '2024-02-01',
    ghgpScope: 1,
    ghgpCategory: 'Mobile Combustion',
    methodology_id: 'GHG_PROTOCOL_CORPORATE',
    methodology_version: '2015',
    quality_tier: 'MEASURED',
    factor_code: 'DIESEL_INDIA',
    factor_version_id: 'factor-ver-001',
    country: 'India',
    state: 'Maharashtra',
    sector: 'Transport'
  };
  
  const mapped = testAdapter['mapLegacyPayload'](legacyWithAliases);
  assert(mapped.activityType === 'Diesel', 'Map payload: activityType from activityType alias');
  assert(mapped.quantity === 500, 'Map payload: quantity from amount alias');
  assert(mapped.unit === 'L', 'Map payload: unit from units alias');
  assert(mapped.activityDate === '2024-02-01', 'Map payload: activityDate from emissionDate alias');
  assert(mapped.scope === 1, 'Map payload: scope from ghgpScope alias');
  assert(mapped.ghgpCategory === 'Mobile Combustion', 'Map payload: ghgpCategory from ghgpCategory alias');
  assert(mapped.methodologyId === 'GHG_PROTOCOL_CORPORATE', 'Map payload: methodologyId from methodology_id alias');
  assert(mapped.methodologyVersion === '2015', 'Map payload: methodologyVersion from methodology_version alias');
  assert(mapped.qualityTier === 'MEASURED', 'Map payload: qualityTier from quality_tier alias');
  assert(mapped.factorCode === 'DIESEL_INDIA', 'Map payload: factorCode from factor_code alias');
  assert(mapped.factorVersionId === 'factor-ver-001', 'Map payload: factorVersionId from factor_version_id alias');
  assert(mapped.geography === 'India', 'Map payload: geography from country alias');
  assert(mapped.region === 'Maharashtra', 'Map payload: region from state alias');
  assert(mapped.sector === 'Transport', 'Map payload: sector from sector alias');
  
  // Test 4: Quantity parsing with commas and strings
  const testQtyParsing = testAdapter['mapLegacyPayload']({ quantity: '1,000.50' });
  assert(testQtyParsing.quantity === 1000.5, 'Quantity parsing: handles comma and decimal');
  
  const testQtyParsing2 = testAdapter['mapLegacyPayload']({ amount: '500' });
  assert(testQtyParsing2.quantity === 500, 'Quantity parsing: handles string numbers');
  
  const testQtyParsing3 = testAdapter['mapLegacyPayload']({ value: null });
  assert(testQtyParsing3.quantity === null, 'Quantity parsing: null returns null');
  
  // Test 5: Client provided values preserved for audit
  const withClientValues = {
    date: '2024-03-01',
    activity: 'Natural Gas',
    quantity: 100,
    unit: 'm3',
    scope: 1,
    co2e: 0.202,
    factor: 0.00202,
    factorCode: 'NG_INDIA',
    factorVersionId: 'factor-ng-001'
  };
  
  const mappedWithClient = testAdapter['mapLegacyPayload'](withClientValues);
  assert(mappedWithClient.clientProvided.co2e === 0.202, 'Client provided: co2e preserved');
  assert(mappedWithClient.clientProvided.factor === 0.00202, 'Client provided: factor preserved');
  assert(mappedWithClient.clientProvided.factorCode === 'NG_INDIA', 'Client provided: factorCode preserved');
  assert(mappedWithClient.clientProvided.factorVersionId === 'factor-ng-001', 'Client provided: factorVersionId preserved');
  
  // Test 6: Defaults applied for missing optional fields
  const minimalPayload = {
    date: '2024-04-01',
    activity: 'Petrol',
    quantity: 50,
    unit: 'L',
    scope: 1
  };
  
  const mappedMinimal = testAdapter['mapLegacyPayload'](minimalPayload);
  assert(mappedMinimal.methodologyId === 'GHG_PROTOCOL_CORPORATE', 'Defaults: methodologyId default');
  assert(mappedMinimal.methodologyVersion === '2015', 'Defaults: methodologyVersion default');
  assert(mappedMinimal.qualityTier === 'ESTIMATED', 'Defaults: qualityTier default');
  assert(mappedMinimal.calculationMethod === 'ACTIVITY_FACTOR', 'Defaults: calculationMethod default');
  assert(mappedMinimal.formulaId === 'ACTIVITY_FACTOR_V1', 'Defaults: formulaId default');
  assert(mappedMinimal.formulaVersion === '1.0.0', 'Defaults: formulaVersion default');
  
  // Test 7: Process manual entry - Electricity (Scope 2)
  const electricityResult = await adapter.processManualEntry({
    date: '2024-05-15',
    activity: 'Electricity',
    quantity: 1000,
    unit: 'kWh',
    scope: 2,
    category: 'Purchased Electricity',
    co2e: 0.727
  }, {
    userId: 'test-user-002',
    organizationId: 'test-org-001',
    requestedBy: 'test-user-002',
    idempotencyKey: 'test-electricity-001'
  });
  
  assert(electricityResult.success === true, 'Process entry: Electricity success');
  assert(electricityResult.ingestionId !== undefined && electricityResult.ingestionId !== '', 'Process entry: ingestionId generated');
  assert(electricityResult.calculation !== undefined, 'Process entry: calculation returned');
  assert(electricityResult.activity !== undefined, 'Process entry: activity returned');
  assert(electricityResult.inputHash !== '', 'Process entry: inputHash generated');
  assert(electricityResult.calculationHash !== '', 'Process entry: calculationHash generated');
  assert(electricityResult.provenance !== null, 'Process entry: provenance returned');
  assert(electricityResult.calculation?.calculatedValue !== undefined, 'Process entry: calculatedValue present');
  assert(typeof electricityResult.calculation.calculatedValue === 'number', 'Process entry: calculatedValue is number');
  assert(electricityResult.calculation.calculatedValue > 0, 'Process entry: calculatedValue positive');
  
  // Test 8: Process manual entry - Diesel (Scope 1)
  const dieselResult = await adapter.processManualEntry({
    date: '2024-06-01',
    activity: 'Diesel',
    quantity: 500,
    unit: 'L',
    scope: 1,
    category: 'Mobile Combustion',
    co2e: 1.34
  }, {
    userId: 'test-user-003',
    organizationId: 'test-org-001',
    requestedBy: 'test-user-003',
    idempotencyKey: 'test-diesel-001'
  });
  
  assert(dieselResult.success === true, 'Process entry: Diesel success');
  assert(dieselResult.calculation?.calculatedValue !== undefined, 'Process entry: Diesel calculatedValue present');
  assert(dieselResult.calculation.calculatedValue > 0, 'Process entry: Diesel calculatedValue positive');
  assert(dieselResult.activity?.scope === 1, 'Process entry: Diesel scope is 1');
  
  // Test 9: Process manual entry - Natural Gas (Scope 1)
  const ngResult = await adapter.processManualEntry({
    date: '2024-07-01',
    activity: 'Natural Gas',
    quantity: 1000,
    unit: 'm3',
    scope: 1,
    category: 'Stationary Combustion',
    co2e: 2.02
  }, {
    userId: 'test-user-004',
    organizationId: 'test-org-001',
    requestedBy: 'test-user-004',
    idempotencyKey: 'test-ng-001'
  });
  
  assert(ngResult.success === true, 'Process entry: Natural Gas success');
  assert(ngResult.calculation?.calculatedValue !== undefined, 'Process entry: NG calculatedValue present');
  
  // Test 10: Process manual entry with factor pinning (explicit factor version)
  const pinnedResult = await adapter.processManualEntry({
    date: '2024-08-01',
    activity: 'Electricity',
    quantity: 1000,
    unit: 'kWh',
    scope: 2,
    factorCode: 'ELECTRICITY_GRID_INDIA',
    factorVersionId: 'f4605f01-1d66-4f3b-be55-6a9c5ae7a623',
    co2e: 0.727
  }, {
    userId: 'test-user-005',
    organizationId: 'test-org-001',
    requestedBy: 'test-user-005',
    idempotencyKey: 'test-pinned-001'
  });
  
  assert(pinnedResult.success === true, 'Process entry: Factor pinning success');
  assert(pinnedResult.calculation?.factorVersionId !== undefined, 'Process entry: Factor version ID in result');
  
  // Test 11: Process manual entry with methodology pinning
  const methodPinnedResult = await adapter.processManualEntry({
    date: '2024-09-01',
    activity: 'Electricity',
    quantity: 500,
    unit: 'kWh',
    scope: 2,
    methodologyId: 'GHG_PROTOCOL_CORPORATE',
    methodologyVersion: '2015',
    co2e: 0.3635
  }, {
    userId: 'test-user-006',
    organizationId: 'test-org-001',
    requestedBy: 'test-user-006',
    idempotencyKey: 'test-method-pinned-001'
  });
  
  assert(methodPinnedResult.success === true, 'Process entry: Methodology pinning success');
  assert(methodPinnedResult.calculation?.methodologyVersion === '2015', 'Process entry: Methodology version pinned');
  
  // Test 12: Process manual entry with formula pinning
  const formulaPinnedResult = await adapter.processManualEntry({
    date: '2024-10-01',
    activity: 'Electricity',
    quantity: 2000,
    unit: 'kWh',
    scope: 2,
    formulaId: 'ACTIVITY_FACTOR_V1',
    formulaVersion: '1.0.0',
    co2e: 1.454
  }, {
    userId: 'test-user-007',
    organizationId: 'test-org-001',
    requestedBy: 'test-user-007',
    idempotencyKey: 'test-formula-pinned-001'
  });
  
  assert(formulaPinnedResult.success === true, 'Process entry: Formula pinning success');
  assert(formulaPinnedResult.calculation?.formulaId === 'ACTIVITY_FACTOR_V1', 'Process entry: Formula ID pinned');
  assert(formulaPinnedResult.calculation?.formulaVersion === '1.0.0', 'Process entry: Formula version pinned');
  
  // Test 13: Validation rejects missing required fields
  const missingActivityResult = await adapter.processManualEntry({
    date: '2024-01-01',
    quantity: 100,
    unit: 'kWh',
    scope: 2,
    co2e: 0.0727
  }, {
    userId: 'test-user-008',
    organizationId: 'test-org-001',
    requestedBy: 'test-user-008',
    idempotencyKey: 'test-missing-activity-001'
  });
  
  assert(missingActivityResult.success === false, 'Validation: Missing activity fails');
  assert(missingActivityResult.errors.length > 0, 'Validation: Errors returned for missing activity');
  
  // Test 14: Validation rejects invalid quantity
  const invalidQtyResult = await adapter.processManualEntry({
    date: '2024-01-01',
    activity: 'Electricity',
    quantity: -100,
    unit: 'kWh',
    scope: 2,
    co2e: -0.0727
  }, {
    userId: 'test-user-009',
    organizationId: 'test-org-001',
    requestedBy: 'test-user-009',
    idempotencyKey: 'test-invalid-qty-001'
  });
  
  assert(invalidQtyResult.success === false, 'Validation: Negative quantity fails');
  assert(invalidQtyResult.errors.length > 0, 'Validation: Errors returned for negative quantity');
  
  // Test 15: Validation rejects invalid scope
  const invalidScopeResult = await adapter.processManualEntry({
    date: '2024-01-01',
    activity: 'Electricity',
    quantity: 100,
    unit: 'kWh',
    scope: 5,
    co2e: 0.0727
  }, {
    userId: 'test-user-010',
    organizationId: 'test-org-001',
    requestedBy: 'test-user-010',
    idempotencyKey: 'test-invalid-scope-001'
  });
  
  assert(invalidScopeResult.success === false, 'Validation: Invalid scope fails');
  
  // Test 16: Validation rejects future date
  const futureDate = new Date(Date.now() + 86400000 * 2).toISOString().split('T')[0];
  const futureDateResult = await adapter.processManualEntry({
    date: futureDate,
    activity: 'Electricity',
    quantity: 100,
    unit: 'kWh',
    scope: 2,
    co2e: 0.0727
  }, {
    userId: 'test-user-011',
    organizationId: 'test-org-001',
    requestedBy: 'test-user-011',
    idempotencyKey: 'test-future-date-001'
  });
  
  assert(futureDateResult.success === false, 'Validation: Future date fails');
  
  // Test 17: Idempotency - same key returns same result
  const idemKey = 'test-idempotency-001';
  const idem1 = await adapter.processManualEntry({
    date: '2024-11-01',
    activity: 'Electricity',
    quantity: 100,
    unit: 'kWh',
    scope: 2,
    co2e: 0.0727
  }, {
    userId: 'test-user-012',
    organizationId: 'test-org-001',
    requestedBy: 'test-user-012',
    idempotencyKey: idemKey
  });
  
  const idem2 = await adapter.processManualEntry({
    date: '2024-11-01',
    activity: 'Electricity',
    quantity: 100,
    unit: 'kWh',
    scope: 2,
    co2e: 0.0727
  }, {
    userId: 'test-user-012',
    organizationId: 'test-org-001',
    requestedBy: 'test-user-012',
    idempotencyKey: idemKey
  });
  
  assert(idem1.success === true && idem2.success === true, 'Idempotency: Both requests succeed');
  assert(idem1.ingestionId === idem2.ingestionId, 'Idempotency: Same ingestionId returned');
  assert(idem1.inputHash === idem2.inputHash, 'Idempotency: Same inputHash');
  assert(idem1.calculationHash === idem2.calculationHash, 'Idempotency: Same calculationHash');
  
  // Test 18: Different idempotency key produces different ingestionId
  const idem3 = await adapter.processManualEntry({
    date: '2024-11-01',
    activity: 'Electricity',
    quantity: 100,
    unit: 'kWh',
    scope: 2,
    co2e: 0.0727
  }, {
    userId: 'test-user-012',
    organizationId: 'test-org-001',
    requestedBy: 'test-user-012',
    idempotencyKey: 'test-idempotency-002'
  });
  
  assert(idem1.ingestionId !== idem3.ingestionId, 'Idempotency: Different key = different ingestionId');
  
  // Test 19: Client-provided CO2e comparison (audit)
  const auditResult = await adapter.processManualEntry({
    date: '2024-12-01',
    activity: 'Electricity',
    quantity: 1000,
    unit: 'kWh',
    scope: 2,
    co2e: 0.727, // This should match canonical calculation
    factor: 0.000727
  }, {
    userId: 'test-user-013',
    organizationId: 'test-org-001',
    requestedBy: 'test-user-013',
    idempotencyKey: 'test-audit-001'
  });
  
  assert(auditResult.success === true, 'Audit: Calculation succeeds');
  assert(typeof auditResult.inputHashMatch === 'boolean', 'Audit: inputHashMatch is boolean');
  assert(typeof auditResult.calculationHashMatch === 'boolean', 'Audit: calculationHashMatch is boolean');
  
  // Test 20: Response structure includes all required fields
  const structureResult = await adapter.processManualEntry({
    date: '2025-01-01',
    activity: 'Electricity',
    quantity: 100,
    unit: 'kWh',
    scope: 2,
    co2e: 0.0727
  }, {
    userId: 'test-user-014',
    organizationId: 'test-org-001',
    requestedBy: 'test-user-014',
    idempotencyKey: 'test-structure-001'
  });
  
  assert(structureResult.ingestionId !== undefined, 'Structure: ingestionId present');
  assert(structureResult.calculation !== undefined, 'Structure: calculation present');
  assert(structureResult.activity !== undefined, 'Structure: activity present');
  assert(Array.isArray(structureResult.errors), 'Structure: errors is array');
  assert(Array.isArray(structureResult.warnings), 'Structure: warnings is array');
  assert(typeof structureResult.inputHash === 'string', 'Structure: inputHash is string');
  assert(typeof structureResult.calculationHash === 'string', 'Structure: calculationHash is string');
  assert(structureResult.provenance !== undefined, 'Structure: provenance present');
  
  // Test 21: Provenance includes required fields
  const provResult = await adapter.processManualEntry({
    date: '2025-02-01',
    activity: 'Electricity',
    quantity: 100,
    unit: 'kWh',
    scope: 2,
    co2e: 0.0727
  }, {
    userId: 'test-user-015',
    organizationId: 'test-org-001',
    requestedBy: 'test-user-015',
    idempotencyKey: 'test-provenance-001'
  });
  
  assert(provResult.provenance?.factor !== undefined, 'Provenance: factor present');
  assert(provResult.provenance?.methodology !== undefined, 'Provenance: methodology present');
  assert(provResult.provenance?.formula !== undefined, 'Provenance: formula present');
  assert(provResult.provenance?.engineVersion !== undefined, 'Provenance: engineVersion present');
  assert(provResult.provenance?.unitConversion !== undefined, 'Provenance: unitConversion present');
  
  // Test 22: Activity normalization includes factor resolution
  const normResult = await adapter.processManualEntry({
    date: '2025-03-01',
    activity: 'Electricity',
    quantity: 500,
    unit: 'kWh',
    scope: 2,
    co2e: 0.3635
  }, {
    userId: 'test-user-016',
    organizationId: 'test-org-001',
    requestedBy: 'test-user-016',
    idempotencyKey: 'test-normalization-001'
  });
  
  assert(normResult.activity?.factorResolution !== undefined, 'Normalization: factorResolution present');
  assert(normResult.activity?.normalizedQuantity !== undefined, 'Normalization: normalizedQuantity present');
  assert(normResult.activity?.normalizedUnit !== undefined, 'Normalization: normalizedUnit present');
  assert(normResult.activity?.activityType === 'Electricity', 'Normalization: activityType preserved');
  
  // Test 23: Hierarchy fields passed through
  const hierarchyResult = await adapter.processManualEntry({
    date: '2025-04-01',
    activity: 'Electricity',
    quantity: 100,
    unit: 'kWh',
    scope: 2,
    co2e: 0.0727,
    businessUnitId: 'bu-001',
    facilityId: 'fac-001',
    assetId: 'asset-001',
    emissionSourceId: 'src-001'
  }, {
    userId: 'test-user-017',
    organizationId: 'test-org-001',
    requestedBy: 'test-user-017',
    idempotencyKey: 'test-hierarchy-001',
    businessUnitId: 'bu-001',
    facilityId: 'fac-001',
    assetId: 'asset-001',
    emissionSourceId: 'src-001'
  });
  
  assert(hierarchyResult.success === true, 'Hierarchy: Request succeeds');
  assert(hierarchyResult.activity?.facilityId === 'fac-001', 'Hierarchy: facilityId preserved');
  assert(hierarchyResult.activity?.assetId === 'asset-001', 'Hierarchy: assetId preserved');
  assert(hierarchyResult.activity?.emissionSourceId === 'src-001', 'Hierarchy: emissionSourceId preserved');
  
  // Test 24: Metadata passed through
  const metadataResult = await adapter.processManualEntry({
    date: '2025-05-01',
    activity: 'Electricity',
    quantity: 100,
    unit: 'kWh',
    scope: 2,
    co2e: 0.0727,
    metadata: { source: 'meter-reading', meterId: 'MTR-001', readingType: 'actual' }
  }, {
    userId: 'test-user-018',
    organizationId: 'test-org-001',
    requestedBy: 'test-user-018',
    idempotencyKey: 'test-metadata-001',
    metadata: { apiVersion: '5.3', client: 'web' }
  });
  
  assert(metadataResult.success === true, 'Metadata: Request succeeds');
  assert(metadataResult.activity?.metadata?.meterId === 'MTR-001', 'Metadata: client metadata preserved');
  assert(metadataResult.calculation?.metadata?.apiVersion === '5.3', 'Metadata: context metadata preserved');
  
  // Test 25: Engine version recorded in calculation
  const engineVersionResult = await adapter.processManualEntry({
    date: '2025-06-01',
    activity: 'Electricity',
    quantity: 100,
    unit: 'kWh',
    scope: 2,
    co2e: 0.0727
  }, {
    userId: 'test-user-019',
    organizationId: 'test-org-001',
    requestedBy: 'test-user-019',
    idempotencyKey: 'test-engine-version-001'
  });
  
  assert(engineVersionResult.calculation?.engineVersion !== undefined, 'Engine version: recorded in calculation');
  assert(engineVersionResult.calculation?.engineVersion?.includes('.'), 'Engine version: semver format');
  
  // Test 26: Geography and sector resolution
  const geoResult = await adapter.processManualEntry({
    date: '2025-07-01',
    activity: 'Electricity',
    quantity: 1000,
    unit: 'kWh',
    scope: 2,
    co2e: 0.727,
    geography: 'India',
    region: 'Maharashtra',
    sector: 'Manufacturing'
  }, {
    userId: 'test-user-020',
    organizationId: 'test-org-001',
    requestedBy: 'test-user-020',
    idempotencyKey: 'test-geo-001'
  });
  
  assert(geoResult.success === true, 'Geography: Request succeeds');
  assert(geoResult.activity?.geography === 'India', 'Geography: geography preserved');
  assert(geoResult.activity?.region === 'Maharashtra', 'Geography: region preserved');
  assert(geoResult.activity?.sector === 'Manufacturing', 'Geography: sector preserved');
  
  // Test 27: Quality tier affects factor selection
  const qualityResult = await adapter.processManualEntry({
    date: '2025-08-01',
    activity: 'Electricity',
    quantity: 1000,
    unit: 'kWh',
    scope: 2,
    qualityTier: 'MEASURED',
    co2e: 0.727
  }, {
    userId: 'test-user-021',
    organizationId: 'test-org-001',
    requestedBy: 'test-user-021',
    idempotencyKey: 'test-quality-001'
  });
  
  assert(qualityResult.success === true, 'Quality tier: Request succeeds');
  assert(qualityResult.activity?.qualityTier === 'MEASURED', 'Quality tier: qualityTier preserved');
  
  // Test 28: Different activity types work
  const activities = [
    { activity: 'Electricity', quantity: 1000, unit: 'kWh', scope: 2, co2e: 0.727 },
    { activity: 'Diesel', quantity: 100, unit: 'L', scope: 1, co2e: 0.268 },
    { activity: 'Petrol', quantity: 50, unit: 'L', scope: 1, co2e: 0.114 },
    { activity: 'Natural Gas', quantity: 500, unit: 'm3', scope: 1, co2e: 1.01 },
    { activity: 'LPG', quantity: 20, unit: 'kg', scope: 1, co2e: 0.06 }
  ];
  
  for (const act of activities) {
    const result = await adapter.processManualEntry({
      date: '2025-09-01',
      ...act
    }, {
      userId: 'test-user-022',
      organizationId: 'test-org-001',
      requestedBy: 'test-user-022',
      idempotencyKey: `test-activity-${act.activity.toLowerCase()}-001`
    });
    assert(result.success === true, `Activity type: ${act.activity} succeeds`);
  }
  
  // Test 29: Error handling for unknown activity
  const unknownActivityResult = await adapter.processManualEntry({
    date: '2025-10-01',
    activity: 'UnknownActivityXYZ',
    quantity: 100,
    unit: 'kWh',
    scope: 2,
    co2e: 0.0727
  }, {
    userId: 'test-user-023',
    organizationId: 'test-org-001',
    requestedBy: 'test-user-023',
    idempotencyKey: 'test-unknown-activity-001'
  });
  
  assert(unknownActivityResult.success === false, 'Error handling: Unknown activity fails');
  assert(unknownActivityResult.errors.length > 0, 'Error handling: Errors for unknown activity');
  
  // Test 30: Unit mismatch detection
  const unitMismatchResult = await adapter.processManualEntry({
    date: '2025-11-01',
    activity: 'Electricity',
    quantity: 1000,
    unit: 'L', // Wrong unit for electricity
    scope: 2,
    co2e: 0.727
  }, {
    userId: 'test-user-024',
    organizationId: 'test-org-001',
    requestedBy: 'test-user-024',
    idempotencyKey: 'test-unit-mismatch-001'
  });
  
  assert(unitMismatchResult.success === false, 'Unit mismatch: Wrong unit fails');
  assert(unitMismatchResult.errors.length > 0, 'Unit mismatch: Errors for wrong unit');
  
  console.log(`\n=== Results: ${passed}/${passed + failed} tests passed ===`);
  if (failed > 0) {
    console.log(`${failed} test(s) failed`);
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('Test runner error:', err);
  process.exit(1);
});