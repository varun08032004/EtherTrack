import 'dotenv/config';
import { aiModelGateway } from '../../services/ai/modelGateway.mts';
import { discoverActivitiesPass1 } from '../../services/ingestion/ai/pass1Extractor';

async function main() {
  console.log('=== Debug Pass 1 Activity Discovery ===\n');

  await aiModelGateway.initialize();

  const testText = `TNEB Electricity Bill
Consumer No: 1234567890
Meter No: 9876543210
Billing Period: August 2024
Current Reading: 12500
Previous Reading: 10000
Consumption: 2,500 units
Contract Demand: 50 KVA
Energy Charges: Rs 15,000
Demand Charges: Rs 5,000
Total Amount: Rs 25,000
Address: 123 Industrial Estate, Chennai, Tamil Nadu, India
GSTIN: 33AAACT1234A1Z5`;

  const classification = {
    documentType: 'ELECTRICITY_BILL',
    confidence: 0.95,
    confidenceBand: 'high',
    extractionStrategy: 'TEXT',
    extractionMethod: 'SEMANTIC_LLM',
    alternatives: [],
    ambiguityFlags: [],
    negativeEvidence: [],
    positiveEvidence: [],
    metadata: { classifierVersion: 'test', modelType: 'test', featuresUsed: [] }
  };

  const context = {
    organizationId: '00000000-0000-0000-0000-000000000001',
    userId: '00000000-0000-0000-0000-000000000002',
  };

  console.log('Testing Pass 1 with electricity bill...\n');

  try {
    const result = await discoverActivitiesPass1(testText, classification, context);
    console.log('\n=== PASS 1 RESULT ===');
    console.log('Activities found:', result.activities.length);
    console.log('Document structure:', JSON.stringify(result.documentStructure, null, 2));
    console.log('Warnings:', result.warnings);
    console.log('Activity count control:', result.activityCountControl);
    
    for (const a of result.activities) {
      console.log('\n--- Activity ---');
      console.log('candidateId:', a.candidateId);
      console.log('activityHint:', a.activityHint);
      console.log('confidence:', a.confidence);
      console.log('evidence:', JSON.stringify(a.evidence));
      console.log('candidateFields:', JSON.stringify(a.candidateFields));
      console.log('pageNumbers:', a.pageNumbers);
      console.log('requiresExtraction:', a.requiresExtraction);
    }
  } catch (e) {
    console.error('ERROR:', e.message);
    if (e.message.includes('Raw:')) {
      console.log('Raw response:', e.message.split('Raw: ')[1]?.substring(0, 1000));
    }
  }
}

main().catch(console.error);