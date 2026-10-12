import 'dotenv/config';
import { ActivityNormalizationEngine } from '../../services/activityNormalizationService';

async function main() {
  const engine = new ActivityNormalizationEngine();
  await engine.initialize();
  
  // Test tkm unit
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
  
  console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error).finally(() => process.exit(0));