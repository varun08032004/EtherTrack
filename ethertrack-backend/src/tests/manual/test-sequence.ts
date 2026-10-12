import 'dotenv/config';
import { ActivityNormalizationEngine } from '../../services/activityNormalizationService';

async function main() {
  const engine = new ActivityNormalizationEngine();
  await engine.initialize();
  
  // Test freight in isolation
  const result = await engine.normalize({
    date: '2024-08-15',
    activity: 'freight',
    quantity: 150,
    unit: 'tkm',
    scope: 3,
    category: 'Upstream Transportation',
    methodologyId: 'GHG_PROTOCOL_CORPORATE',
    methodologyVersion: '2015',
    qualityTier: 'ESTIMATED',
    evidenceIds: [],
    facilityId: 'Pune Plant',
    assetId: '',
    emissionSourceId: '',
    buId: '',
    periodId: '',
    methodologyVersionId: '',
    factorVersionId: '',
    factorCode: '',
    geography: 'INDIA',
    sector: 'ALL',
    calculationMethod: 'ACTIVITY_FACTOR',
    formulaId: 'ACTIVITY_FACTOR_V1',
    formulaVersion: '1.0.0',
    metadata: {},
    requestedBy: 'manual-entry',
    requestedAt: new Date().toISOString()
  });
  
  console.log('Freight isolated test:');
  console.log('Success:', result.success);
  if (!result.success) {
    console.log('Errors:', result.errors);
  } else {
    console.log('Activity:', result.activity?.activityType);
    console.log('Unit:', result.activity?.normalizedUnit);
  }
  
  // Now test with a fresh engine after running another activity first
  console.log('\n--- Testing after Electricity ---');
  const engine2 = new ActivityNormalizationEngine();
  await engine2.initialize();
  
  // First do electricity
  const elecResult = await engine2.normalize({
    date: '2024-08-15',
    activity: 'electricity',
    quantity: 12500,
    unit: 'kWh',
    scope: 2,
    category: 'Purchased Electricity',
    methodologyId: 'GHG_PROTOCOL_CORPORATE',
    methodologyVersion: '2015',
    qualityTier: 'ESTIMATED',
    evidenceIds: [],
    facilityId: 'Pune Plant',
    assetId: '',
    emissionSourceId: '',
    buId: '',
    periodId: '',
    methodologyVersionId: '',
    factorVersionId: '',
    factorCode: '',
    geography: 'INDIA',
    sector: 'ALL',
    calculationMethod: 'ACTIVITY_FACTOR',
    formulaId: 'ACTIVITY_FACTOR_V1',
    formulaVersion: '1.0.0',
    metadata: {},
    requestedBy: 'manual-entry',
    requestedAt: new Date().toISOString()
  });
  console.log('Electricity:', elecResult.success ? 'OK' : 'FAILED');
  
  // Now test freight with same engine
  const freightResult = await engine2.normalize({
    date: '2024-08-15',
    activity: 'freight',
    quantity: 150,
    unit: 'tkm',
    scope: 3,
    category: 'Upstream Transportation',
    methodologyId: 'GHG_PROTOCOL_CORPORATE',
    methodologyVersion: '2015',
    qualityTier: 'ESTIMATED',
    evidenceIds: [],
    facilityId: 'Pune Plant',
    assetId: '',
    emissionSourceId: '',
    buId: '',
    periodId: '',
    methodologyVersionId: '',
    factorVersionId: '',
    factorCode: '',
    geography: 'INDIA',
    sector: 'ALL',
    calculationMethod: 'ACTIVITY_FACTOR',
    formulaId: 'ACTIVITY_FACTOR_V1',
    formulaVersion: '1.0.0',
    metadata: {},
    requestedBy: 'manual-entry',
    requestedAt: new Date().toISOString()
  });
  console.log('Freight after Electricity:', freightResult.success ? 'OK' : 'FAILED');
  if (!freightResult.success) {
    console.log('Errors:', freightResult.errors);
  }
}

main().catch(console.error).finally(() => process.exit(0));