import 'dotenv/config';
import { ActivityNormalizationEngine } from '../../services/activityNormalizationService';

async function main() {
  const engine = new ActivityNormalizationEngine();
  await engine.initialize();
  
  const result = await engine.normalize({
    date: '2026-08-15',
    activity: 'GRID_ELECTRICITY',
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
    requestedBy: 'test',
    requestedAt: new Date().toISOString()
  });
  
  console.log('Result:', JSON.stringify(result, null, 2));
}

main().catch(console.error);