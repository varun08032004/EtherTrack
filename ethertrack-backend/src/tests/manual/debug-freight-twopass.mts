import 'dotenv/config';
import { createTwoPassExtractor } from '../../services/ingestion/ai/twoPassExtractor.ts';
import type { DocumentClassification, AIExtractionContext } from '../../services/ingestion/ai/types';

const GOLD_FREIGHT_002 = `INVOICE

Blue Dart Express Ltd.
Blue Dart Centre, Sahar Airport Road, Andheri East, Mumbai - 400099
GSTIN: 27AAACB1234A1Z5
CIN: U63090MH1991PLC063892

BILL TO:
EtherTrack Manufacturing Pvt Ltd
Plot 42, MIDC Industrial Area, Pune - 411019
GSTIN: 27AAACE5678B2Z6
State: Maharashtra (27)

SHIP TO:
EtherTrack Manufacturing Pvt Ltd
Plot 42, MIDC Industrial Area, Pune - 411019
GSTIN: 27AAACE5678B2Z6

Invoice No: BD/2024-25/001254
Date: 15-Aug-2024
Due Date: 14-Sep-2024
LR No: BDLR123456789
Vehicle No: MH12AB1234
Driver: Rajesh Kumar
Contact: +91-9876543210

DESCRIPTION OF SERVICES:
Freight Transportation Services - Mumbai to Pune
Shipment Details:
  Origin: Mumbai (Bhiwandi Warehouse)
  Destination: Pune (MIDC Plant)
  Distance: 1,420 km
  Weight: 25,000 kg (25 tonnes)
  Shipments: 1

CHARGES:
Freight Charges: ₹ 1,25,000
Fuel Surcharge: ₹ 18,750
Toll Charges: ₹ 8,500
Loading/Unloading: ₹ 3,200
Documentation Fees: ₹ 500

Subtotal: ₹ 1,55,950
CGST (9%): ₹ 14,035.50
SGST (9%): ₹ 14,035.50
Total: ₹ 1,84,021

Payment Terms: Net 30 days
Bank Details: HDFC Bank, A/c: 50200012345678, IFSC: HDFC0001234

Declaration: We declare that this invoice shows the actual price of the services described and that all particulars are true and correct.`;

async function runTwoPassExtractorDebug() {
  console.log('=== TWO PASS EXTRACTOR DEBUG ===\n');
  
  const classification: DocumentClassification = {
    documentType: 'FREIGHT_INVOICE',
    confidence: 0.95,
    strategy: 'HYBRID',
    carbonRelevant: true,
    routingDecision: 'llm',
  };
  
  const context: AIExtractionContext = {
    organizationId: 'org-ethertrack-demo',
    userId: 'user-debug',
    tenantId: 'tenant-demo',
    documentId: 'gold-freight-002',
    previousExtractions: [],
    semanticMappings: [],
    facilityRegistry: [],
    supplierRegistry: [],
  };

  const extractor = createTwoPassExtractor({
    enablePass1Discovery: true,
    enablePass2Extraction: true,
    enableValidation: true,
    enableRetry: true,
    maxRetries: 1,
    retryOnIncomplete: true,
  });

  console.log('--- Running TwoPassExtractor ---');
  const result = await extractor.extract(GOLD_FREIGHT_002, classification, context);

  console.log('\n=== PASS 1 OUTPUT ===');
  console.log('Activities discovered:', result.pass1.activities.length);
  for (const a of result.pass1.activities) {
    console.log(`  ${a.candidateId}: ${a.activityHint} (confidence: ${a.confidence})`);
    console.log(`    Evidence: ${a.evidence.text.substring(0, 100)}...`);
    console.log(`    Candidate fields:`, JSON.stringify(a.candidateFields, null, 2));
  }
  console.log('Activity count control:', result.pass1.activityCountControl);

  console.log('\n=== PASS 2 OUTPUT ===');
  console.log('Activities extracted:', result.pass2.length);
  for (const p2 of result.pass2) {
    console.log(`  ${p2.candidateId}: ${p2.activityType}`);
    console.log(`    Quantity: ${p2.quantity.value} ${p2.quantity.unit} (conf: ${p2.quantity.confidence})`);
    console.log(`    Unit: ${p2.unit.value} (conf: ${p2.unit.confidence})`);
    console.log(`    ActivityDate: ${p2.activityDate?.value}`);
    console.log(`    Supplier: ${p2.supplier?.value}`);
    console.log(`    Facility: ${p2.facility?.value}`);
    console.log(`    Geography: ${p2.geography?.value}`);
    console.log(`    Region: ${p2.region?.value}`);
    console.log(`    City: ${p2.city?.value}`);
    console.log(`    Scope: ${p2.scope?.value}`);
    console.log(`    Category: ${p2.category?.value}`);
    console.log(`    Extraction Confidence: ${p2.extractionConfidence}`);
    console.log(`    Warnings: ${p2.warnings.join(', ') || 'none'}`);
  }

  console.log('\n=== VALIDATION ===');
  console.log('Completeness:', result.validation);
  console.log('Evidence Validation:', result.evidenceValidation);
  console.log('Contradictions:', result.contradictions);

  console.log('\n=== FINAL ACTIVITIES ===');
  console.log('Count:', result.finalActivities.length);
  for (const fa of result.finalActivities) {
    console.log(`  Activity ID: ${fa.activityId}`);
    console.log(`  Activity Type: ${fa.classification.activityType}`);
    console.log(`  Scope: ${fa.classification.scope}`);
    console.log(`  Category: ${fa.classification.category}`);
    console.log(`  Quantity: ${fa.reconstructedActivity.fields.quantity?.value}`);
    console.log(`  Unit: ${fa.reconstructedActivity.fields.unit?.value}`);
    console.log(`  Activity Date: ${fa.reconstructedActivity.fields.activityDate?.value}`);
    console.log(`  Supplier: ${fa.reconstructedActivity.fields.supplier?.value}`);
    console.log(`  Facility: ${fa.reconstructedActivity.fields.facility?.value}`);
    console.log(`  Geography: ${fa.reconstructedActivity.fields.geography?.value}`);
    console.log(`  Region: ${fa.reconstructedActivity.fields.region?.value}`);
    console.log(`  City: ${fa.reconstructedActivity.fields.city?.value}`);
    console.log(`  Confidence Overall: ${fa.confidence.overall}`);
    console.log(`  Confidence Band: ${fa.confidence.confidenceBand}`);
  }

  // Save full result
  const fs = await import('fs');
  const path = await import('path');
  const debugDir = path.join(process.cwd(), 'debug-output', 'gold-freight-002-twopass');
  fs.mkdirSync(debugDir, { recursive: true });
  fs.writeFileSync(path.join(debugDir, 'full_result.json'), JSON.stringify(result, null, 2));
  console.log('\nFull result saved to:', debugDir);
}

runTwoPassExtractorDebug().catch(console.error);