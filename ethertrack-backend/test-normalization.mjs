import { ActivityNormalizationEngine } from './src/services/activityNormalizationService.js';
import { Decimal } from 'decimal.js';

async function testNormalization() {
  console.log('Testing ActivityNormalizationEngine...');
  
  const engine = new ActivityNormalizationEngine();
  await engine.initialize();
  console.log('Engine initialized');

  // Test with valid input
  const testInput = {
    date: '2024-01-15',
    activity: 'diesel',
    quantity: 500,
    unit: 'L',
    scope: 1,
    category: 'Stationary Combustion',
    methodologyId: 'GHG_PROTOCOL_CORPORATE',
    methodologyVersion: '2015',
    qualityTier: 'ESTIMATED',
    evidenceIds: [],
    facilityId: undefined,
    assetId: undefined,
    emissionSourceId: undefined,
    buId: undefined,
    periodId: undefined,
    methodologyVersionId: undefined,
    factorVersionId: undefined,
    factorCode: undefined,
    geography: 'INDIA',
    sector: 'ALL',
    calculationMethod: 'ACTIVITY_FACTOR',
    formulaId: 'ACTIVITY_FACTOR_V1',
    formulaVersion: '1.0.0',
    metadata: {},
    requestedBy: 'test',
    requestedAt: new Date().toISOString()
  };

  console.log('\nTesting with valid input...');
  const result = await engine.normalize(testInput);
  console.log('Success:', result.success);
  if (result.success) {
    console.log('Activity:', result.activity?.activityType);
    console.log('Normalized quantity:', result.activity?.normalizedQuantity?.toString());
    console.log('Normalized unit:', result.activity?.normalizedUnit);
    console.log('Scope:', result.activity?.scope);
  } else {
    console.log('Errors:', result.errors);
  }

  // Test with undefined activity
  console.log('\nTesting with undefined activity...');
  const badInput = { ...testInput, activity: undefined };
  const result2 = await engine.normalize(badInput);
  console.log('Success:', result2.success);
  console.log('Errors:', result2.errors);

  // Test with activity = "undefined" string
  console.log('\nTesting with activity = "undefined" string...');
  const badInput2 = { ...testInput, activity: 'undefined' };
  const result3 = await engine.normalize(badInput2);
  console.log('Success:', result3.success);
  console.log('Errors:', result3.errors);
}

testNormalization().catch(console.error);