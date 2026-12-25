import { ActivityNormalizationEngine } from './src/services/activityNormalizationService.js';

async function testScopeCategory() {
  console.log('Testing normalizeScopeAndCategory directly...');
  
  const engine = new ActivityNormalizationEngine();
  await engine.initialize();
  
  const rawInput = {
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

  console.log('Testing normalizeScopeAndCategory...');
  try {
    // Access private method via bracket notation
    const result = await engine['normalizeScopeAndCategory'](rawInput);
    console.log('Result:', JSON.stringify(result, null, 2));
  } catch (error) {
    console.error('Error:', error.message);
    console.error(error.stack);
  }
}

testScopeCategory().catch(console.error);