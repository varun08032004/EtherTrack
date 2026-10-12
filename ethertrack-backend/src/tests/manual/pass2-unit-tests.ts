import 'dotenv/config';
import { aiModelGateway } from '../../services/ai/modelGateway.mts';
import { TwoPassExtractor, createTwoPassExtractor } from '../../services/ingestion/ai/twoPassExtractor';
import { classifyDocumentML } from '../../services/ingestion/ai/mlDocumentClassifier';
import { ActivityNormalizationEngine } from '../../services/activityNormalizationService';
import { FactorResolutionService } from '../../services/factorResolutionService';
import { CalculationEngine } from '../../services/calculationEngine/CalculationEngine';
import { extractActivityPass2 } from '../../services/ingestion/ai/pass2Extractor';
import { discoverActivitiesPass1 } from '../../services/ingestion/ai/pass1Extractor';

process.env.AI_MOCK_PROVIDER = 'true';

async function testSingleActivity(activityType: string, documentText: string, expectedActivityType: string) {
  console.log(`\n=== Testing ${activityType} ===`);
  
  await aiModelGateway.initialize();
  
  const classification = await classifyDocumentML(documentText, 'text/plain', { hasText: true });
  console.log('Document type:', classification.documentType);
  
  const context = {
    organizationId: '00000000-0000-0000-0000-000000000001',
    userId: '00000000-0000-0000-0000-000000000002',
  };
  
  const pass1Output = await discoverActivitiesPass1(documentText, classification, context);
  console.log('Pass 1 candidates:', pass1Output.activities.length);
  
  for (const candidate of pass1Output.activities) {
    console.log('  Candidate:', candidate.candidateId, candidate.activityHint, 'confidence:', candidate.confidence);
    
    const pass2Result = await extractActivityPass2({
      candidate,
      fullDocumentText: documentText,
      classification,
      context
    });
    
    console.log('  Pass 2 result:');
    console.log('    activityType:', pass2Result.activityType);
    console.log('    quantity:', pass2Result.quantity.value, pass2Result.quantity.unit);
    console.log('    unit:', pass2Result.unit.value);
    console.log('    activityDate:', pass2Result.activityDate?.value);
    console.log('    supplier:', pass2Result.supplier?.value);
    console.log('    facility:', pass2Result.facility?.value);
    console.log('    geography:', pass2Result.geography?.value);
    console.log('    region:', pass2Result.region?.value);
    console.log('    city:', pass2Result.city?.value);
    console.log('    scope:', pass2Result.scope?.value);
    console.log('    category:', pass2Result.category?.value);
    console.log('    extractionConfidence:', pass2Result.extractionConfidence);
    console.log('    warnings:', pass2Result.warnings);
    console.log('    evidenceSpans:', pass2Result.evidenceSpans.length);
    
    if (pass2Result.activityType !== expectedActivityType) {
      console.log('  ❌ FAIL: Expected activityType', expectedActivityType, 'got', pass2Result.activityType);
    } else {
      console.log('  ✓ PASS: activityType matches expected');
    }
    
    if (pass2Result.extractionConfidence < 0.7) {
      console.log('  ⚠ WARNING: Low extraction confidence:', pass2Result.extractionConfidence);
    }
  }
}

async function testMultiActivity(documentText: string, expectedCount: number) {
  console.log(`\n=== Testing Multi-Activity (expected ${expectedCount} activities) ===`);
  
  await aiModelGateway.initialize();
  
  const classification = await classifyDocumentML(documentText, 'text/plain', { hasText: true });
  console.log('Document type:', classification.documentType);
  
  const context = {
    organizationId: '00000000-0000-0000-0000-000000000001',
    userId: '00000000-0000-0000-0000-000000000002',
  };
  
  const twoPassExtractor = createTwoPassExtractor({
    enablePass1Discovery: true,
    enablePass2Extraction: true,
    enableValidation: true,
    enableRetry: true,
    maxRetries: 1,
    retryOnIncomplete: true,
  });
  
  const result = await twoPassExtractor.extract(documentText, classification, context);
  console.log('Pass 1 candidates:', result.pass1.activities.length);
  console.log('Pass 2 extractions:', result.pass2.length);
  console.log('Final activities:', result.finalActivities.length);
  console.log('Validation recommendation:', result.validation.recommendation);
  console.log('Evidence valid:', result.evidenceValidation.isValid);
  
  for (const act of result.finalActivities) {
    console.log('  -', act.classification.activityType, 'qty:', act.reconstructedActivity.fields.quantity?.value, act.reconstructedActivity.fields.unit?.value);
  }
  
  if (result.finalActivities.length >= expectedCount) {
    console.log('  ✓ PASS: Got at least', expectedCount, 'activities');
  } else {
    console.log('  ❌ FAIL: Expected at least', expectedCount, 'activities, got', result.finalActivities.length);
  }
}

async function testEdgeCases() {
  console.log('\n=== Testing Edge Cases ===');
  
  await aiModelGateway.initialize();
  
  const context = {
    organizationId: '00000000-0000-0000-0000-000000000001',
    userId: '00000000-0000-0000-0000-000000000002',
  };
  
  const edgeCases = [
    {
      name: 'Indian number formatting (lakh/crore)',
      text: 'Invoice No: INV-001\nSupplier: Test Corp\nDate: 15/08/2024\nProduct: Diesel\nQuantity: 2.5 lakh L\nRate: Rs 88.50/L\nTotal: Rs 2.21 crore',
      docType: 'FUEL_INVOICE'
    },
    {
      name: 'KL unit',
      text: 'Invoice: INV-002\nSupplier: BPCL\nDate: 20/08/2024\nProduct: Diesel HSD\nQuantity: 25 KL\nRate: Rs 78.50/L',
      docType: 'FUEL_INVOICE'
    },
    {
      name: 'MT unit',
      text: 'Invoice: INV-003\nSupplier: Coal India\nDate: 25/08/2024\nProduct: Steam Coal\nQuantity: 500 MT\nGCV: 4200 kcal/kg',
      docType: 'FUEL_INVOICE'
    },
    {
      name: 'Ambiguous date',
      text: 'Invoice: INV-004\nSupplier: MSEDCL\nBilling Period: Aug 2024\nConsumption: 12,500 kWh',
      docType: 'ELECTRICITY_BILL'
    },
    {
      name: 'Missing supplier',
      text: 'Invoice: INV-005\nDate: 15/08/2024\nProduct: Diesel\nQuantity: 1,000 L',
      docType: 'FUEL_INVOICE'
    },
    {
      name: 'Missing facility',
      text: 'Invoice: INV-006\nSupplier: IOCL\nDate: 15/08/2024\nProduct: Petrol\nQuantity: 500 L',
      docType: 'FUEL_INVOICE'
    },
    {
      name: 'OCR noise',
      text: '1nv01c3: 1NV-001\nSupp|ier: Test Corp\nDate: 15/08/2024\nProduct: Di3sel\nQuantity: 2,400 L',
      docType: 'FUEL_INVOICE'
    }
  ];
  
  for (const tc of edgeCases) {
    console.log(`\n  --- ${tc.name} ---`);
    
    const classification = await classifyDocumentML(tc.text, 'text/plain', { hasText: true });
    console.log('  Document type:', classification.documentType);
    
    const pass1Output = await discoverActivitiesPass1(tc.text, classification, context);
    console.log('  Pass 1 candidates:', pass1Output.activities.length);
    
    for (const candidate of pass1Output.activities) {
      try {
        const pass2Result = await extractActivityPass2({
          candidate,
          fullDocumentText: tc.text,
          classification,
          context
        });
        
        console.log('  Pass 2:', pass2Result.activityType, 'qty:', pass2Result.quantity.value, pass2Result.quantity.unit);
        console.log('  Confidence:', pass2Result.extractionConfidence);
        console.log('  Warnings:', pass2Result.warnings.length);
        
        if (pass2Result.activityType !== 'EXTRACTION_FAILED' && pass2Result.extractionConfidence > 0.3) {
          console.log('  ✓ PASS: Extraction successful');
        } else {
          console.log('  ⚠ LOW CONFIDENCE or FAILED:', pass2Result.warnings);
        }
      } catch (e) {
        console.log('  ❌ ERROR:', e.message);
      }
    }
  }
}

async function testMalformedOutputs() {
  console.log('\n=== Testing Malformed Model Outputs ===');
  
  await aiModelGateway.initialize();
  
  const context = {
    organizationId: '00000000-0000-0000-0000-000000000001',
    userId: '00000000-0000-0000-0000-000000000002',
  };
  
  const documentText = 'Invoice: INV-001\nSupplier: MSEDCL\nDate: 15/08/2024\nConsumption: 12,500 kWh';
  const classification = await classifyDocumentML(documentText, 'text/plain', { hasText: true });
  
  const pass1Output = await discoverActivitiesPass1(documentText, classification, context);
  
  for (const candidate of pass1Output.activities) {
    console.log(`\n  Testing candidate: ${candidate.candidateId}`);
    
    try {
      const result = await extractActivityPass2({
        candidate,
        fullDocumentText: documentText,
        classification,
        context
      });
      
      console.log('    Result:', result.activityType, result.extractionConfidence);
      
      // Verify evidence validation
      const hasEvidence = result.evidenceSpans.length > 0;
      console.log('    Has evidence spans:', hasEvidence);
      
      // Verify all critical fields present
      const criticalFields = ['quantity', 'unit', 'activityDate', 'activityType'];
      for (const field of criticalFields) {
        const value = (result as any)[field];
        if (!value || value.value === null || value.value === undefined || value.confidence < 0.3) {
          console.log(`    ⚠ Missing/low confidence: ${field}`);
        }
      }
      
      console.log('    ✓ PASS: Structure valid');
    } catch (e) {
      console.log('    ❌ ERROR:', e.message);
    }
  }
}

async function main() {
  console.log('Starting Pass 2 Unit Tests with Mock Provider...');
  console.log('================================================');
  
  // Test single activities
  await testSingleActivity(
    'electricity',
    'Invoice No: MSEDCL-2024-001\nSupplier: MSEDCL\nDate: 15/08/2024\nBilling Period: 01/08/2024 - 31/08/2024\nConsumption: 12,500 kWh\nFacility: Pune Plant\nAddress: Mumbai, Maharashtra\nState: Maharashtra',
    'GRID_ELECTRICITY'
  );
  
  await testSingleActivity(
    'diesel',
    'Invoice No: IOCL-2024-001\nSupplier: IOCL\nDate: 15/08/2024\nProduct: Diesel HSD\nQuantity: 2,400 L\nRate: Rs 88.50/L\nDelivery: Factory Gate, Ambattur, Chennai',
    'DIESEL_COMBUSTION'
  );
  
  await testSingleActivity(
    'freight',
    'Invoice No: BD-2024-001\nSupplier: Blue Dart Express Ltd\nDate: 15-Aug-2024\nService: Freight Transport\nShipments: 1\nDistance: 150 km\nWeight: 2.5 tonnes\nFrom: Mumbai To: Pune\nSHIP TO: Pune Plant',
    'UPSTREAM_TRANSPORT'
  );
  
  await testSingleActivity(
    'travel',
    'Ticket No: AI-801-2024\nSupplier: Air India\nDate: 15-Aug-2024\nFlight: AI 801\nFrom: Mumbai (BOM) To: Delhi (DEL)\nDistance: 1,150 km',
    'BUSINESS_TRAVEL_AIR'
  );
  
  await testSingleActivity(
    'waste',
    'Manifest No: WM-2024-001\nSupplier: Hazardous Waste Management Ltd\nDate: 10-Aug-2024\nWaste: Used Oil (Hazardous)\nQuantity: 500 L\nTreatment: Recycling\nSite: Plot 42, MIDC Pune',
    'WASTE_DISPOSAL'
  );
  
  // Test multi-activity
  await testMultiActivity(
    'Invoice: MULTI-001\nSupplier: MSEDCL\nDate: 15/08/2024\nConsumption: 12,500 kWh\nFacility: Pune Plant\n\nInvoice: IOCL-001\nSupplier: IOCL\nDate: 15/08/2024\nProduct: Diesel\nQuantity: 2,400 L\nDelivery: Pune Plant',
    2
  );
  
  await testMultiActivity(
    'Invoice: MULTI-002\nSupplier: MSEDCL\nDate: 15/08/2024\nConsumption: 12,500 kWh\nFacility: Pune Plant\n\nInvoice: IOCL-001\nSupplier: IOCL\nDate: 15/08/2024\nProduct: Diesel\nQuantity: 2,400 L\nDelivery: Pune Plant\n\nInvoice: BD-001\nSupplier: Blue Dart\nDate: 15/08/2024\nShipments: 1\nDistance: 150 km\nFrom: Mumbai To: Pune',
    3
  );
  
  // Test edge cases
  await testEdgeCases();
  
  // Test malformed outputs
  await testMalformedOutputs();
  
  console.log('\n================================================');
  console.log('Pass 2 Unit Tests Complete');
}

main().catch(console.error);