import 'dotenv/config';
import { aiModelGateway } from '../../services/ai/modelGateway.mts';
import { ManualEntryAdapter } from '../../services/ingestion/manualEntryAdapter';
import { getFileImportAdapter } from '../../services/ingestion/file/fileImportAdapter';
import { classifyDocumentML } from '../../services/ingestion/ai/mlDocumentClassifier';
import { TwoPassExtractor, createTwoPassExtractor } from '../../services/ingestion/ai/twoPassExtractor';
import { classifyDocumentML } from '../../services/ingestion/ai/mlDocumentClassifier';
import { ActivityNormalizationEngine } from '../../services/activityNormalizationService';
import { FactorResolutionService } from '../../services/factorResolutionService';
import { CalculationEngine } from '../../services/calculationEngine/CalculationEngine';

process.env.AI_MOCK_PROVIDER = 'true';

async function main() {
  console.log('Starting cross-ingestion equivalence test...');
  
  await aiModelGateway.initialize();
  
  const fileImportAdapter = getFileImportAdapter({
    enablePass1Discovery: true,
    enablePass2Extraction: true,
    enableValidation: true,
    enableRetry: true,
    maxRetries: 1,
    retryOnIncomplete: true,
  });
  
  const manualEntryAdapter = new ManualEntryAdapter();
  await manualEntryAdapter.initialize();
  
  const normalizationEngine = new ActivityNormalizationEngine();
  await normalizationEngine.initialize();
  
  const factorService = new FactorResolutionService();
  const calculationEngine = new CalculationEngine();
  await calculationEngine.initialize();
  
  const twoPassExtractor = createTwoPassExtractor({
    enablePass1Discovery: true,
    enablePass2Extraction: true,
    enableValidation: true,
    enableRetry: true,
    maxRetries: 1,
    retryOnIncomplete: true,
  });
  
  const testContext = {
    organizationId: '00000000-0000-0000-0000-000000000001',
    userId: '00000000-0000-0000-0000-000000000002',
    requestedBy: '00000000-0000-0000-0000-000000000002',
  };
  
  // Test 1: Electricity
  console.log('\n=== Testing Electricity ===');
  
  const documentText = 'Invoice No: MSEDCL-2024-001\nSupplier: MSEDCL\nDate: 15/08/2024\nBilling Period: 01/08/2024 - 31/08/2024\nConsumption: 12,500 kWh\nFacility: Pune Plant';
  
  console.log('\n--- Testing Manual Entry (Normalization Only) ---');
  const manualNormResult = await normalizationEngine.normalize({
    date: '2024-08-15',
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
    requestedBy: 'manual-entry',
    requestedAt: new Date().toISOString()
  });
  
  console.log('Manual Entry Normalization:', manualNormResult.success ? 'PASS' : 'FAIL');
  if (!manualNormResult.success) {
    console.log('  Errors:', manualNormResult.errors);
  }
  if (manualNormResult.success && manualNormResult.activity) {
    console.log('  Activity Type:', manualNormResult.activity.activityType);
    console.log('  Normalized Quantity:', manualNormResult.activity.normalizedQuantity.toString());
    console.log('  Normalized Unit:', manualNormResult.activity.normalizedUnit);
    console.log('  Activity Date:', manualNormResult.activity.activityDate);
    console.log('  Scope:', manualNormResult.activity.scope);
    console.log('  GHGP Category:', manualNormResult.activity.ghgpCategory);
  }
  
  // Test CSV
  console.log('\n--- Testing CSV (AI Extraction) ---');
  const classification = await classifyDocumentML(documentText, 'text/plain', { hasText: true });
  console.log('Doc type:', classification.documentType);
  
  const result = await twoPassExtractor.extract(documentText, classification, testContext);
  console.log('Pass 1:', result.pass1.activities.length, 'candidates');
  console.log('Pass 2:', result.pass2.length, 'extractions');
  console.log('Final:', result.finalActivities.length, 'activities');
  for (const act of result.finalActivities) {
    console.log('  -', act.classification.activityType, 'qty:', act.reconstructedActivity.fields.quantity?.value, act.reconstructedActivity.fields.unit?.value);
    console.log('    Date:', act.reconstructedActivity.fields.activityDate?.value);
    console.log('    Supplier:', act.reconstructedActivity.fields.supplier?.value);
    console.log('    Facility:', act.reconstructedActivity.fields.geography?.value);
  }
  console.log('Expected: GRID_ELECTRICITY qty: 12500 kWh');
  
  // Compare
  console.log('\n=== EQUIVALENCE CHECK ===');
  if (manualNormResult.success && manualNormResult.activity && result.finalActivities.length > 0) {
    const manualAct = manualNormResult.activity;
    const aiAct = result.finalActivities[0];
    
    const activityMatch = manualAct.activityType === aiAct.classification.activityType;
    const qtyMatch = manualAct.normalizedQuantity.toString() === String(aiAct.reconstructedActivity.fields.quantity?.value);
    const unitMatch = manualAct.normalizedUnit.toLowerCase() === String(aiAct.reconstructedActivity.fields.unit?.value).toLowerCase();
    
    console.log('Activity Type Match:', activityMatch ? '✓' : '✗', `(Manual: ${manualAct.activityType}, AI: ${aiAct.classification.activityType})`);
    console.log('Quantity Match:', qtyMatch ? '✓' : '✗', `(Manual: ${manualAct.normalizedQuantity}, AI: ${aiAct.reconstructedActivity.fields.quantity?.value})`);
    console.log('Unit Match:', unitMatch ? '✓' : '✗', `(Manual: ${manualAct.normalizedUnit}, AI: ${aiAct.reconstructedActivity.fields.unit?.value})`);
    
    if (activityMatch && qtyMatch && unitMatch) {
      console.log('\n✓ EQUIVALENCE PROVEN: Manual entry and CSV/AI extraction produce the same canonical carbon truth!');
    } else {
      console.log('\n✗ EQUIVALENCE FAILED: Differences detected between ingestion pathways.');
    }
  }
  
  console.log('\nDone!');
}

main().catch(console.error);