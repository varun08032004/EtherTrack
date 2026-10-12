import 'dotenv/config';
import { aiModelGateway } from '../../services/ai/modelGateway.mts';
import { discoverActivitiesPass1 } from '../../services/ingestion/ai/pass1Extractor';

const testCases = [
  {
    name: 'FREIGHT_INVOICE',
    text: `INVOICE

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

DESCRIPTION OF SERVICES:
Freight Charges - Road Transport
From: Mumbai (BOM) To: Pune (PNQ)
Distance: 150 km
Weight: 2.5 tonnes
Rate per tonne-km: Rs 3.50
Freight Amount: Rs 1,312.50
Fuel Surcharge: Rs 150.00
Toll Charges: Rs 200.00
Loading/Unloading: Rs 100.00
Total Freight: Rs 1,762.50
CGST (9%): Rs 158.63
SGST (9%): Rs 158.63
Invoice Total: Rs 2,079.76

Shipments: 1
Consignment Weight: 2500 kg`
  },
  {
    name: 'FUEL_INVOICE (Diesel)',
    text: `Indian Oil Corporation Ltd
Invoice No: INV-2024-001234
Date: 15/08/2024
Supplier: IOCL, Chennai Division
Product: Diesel HSD (High Speed Diesel)
Quantity: 2,400 L
Rate: Rs 88.50/L
Amount: Rs 2,12,400
GST: 18% (Rs 38,232)
Total: Rs 2,50,632
Delivery Location: Factory Gate, Ambattur, Chennai
GSTIN: 33AAACI1234B2Z6`
  },
  {
    name: 'FUEL_INVOICE (LPG)',
    text: `Bharat Petroleum Corporation Ltd (BPCL)
Invoice No: BPCL/2024/004567
Date: 20-Aug-2024
Product: LPG Commercial Cylinder (19 kg)
Quantity: 20 cylinders
Net Weight: 380 kg
Rate per kg: Rs 75.00
Amount: Rs 28,500
GST: 18% (Rs 5,130)
Total: Rs 33,630
Delivery: Factory Gate, Pune
GSTIN: 27AABCB5678C3Z7`
  },
  {
    name: 'TRAVEL_DOCUMENT',
    text: `Air India
Booking Ref: AI123456
Passenger: Rajesh Kumar
Flight: AI 801
Date: 15-Aug-2024
From: Mumbai (BOM) To: Delhi (DEL)
Class: Economy
Distance: 1,150 km
Fare: Rs 8,500
Taxes: Rs 2,125
Total: Rs 10,625
Passenger Type: Business Travel
GSTIN: 27AAACA1234A1Z5`
  },
  {
    name: 'WASTE_MANIFEST',
    text: `Hazardous Waste Management Ltd
Manifest No: HWM/2024/001234
Date: 10-Aug-2024
Generator: EtherTrack Manufacturing Pvt Ltd
Plot 42, MIDC Industrial Area, Pune
GSTIN: 27AAACE5678B2Z6

Waste Description: Used Oil (Hazardous)
Quantity: 500 L
Treatment: Recycling
Disposal Facility: Eco-Recycle Pvt Ltd
Transport: Green Transport Co.
Vehicle No: MH14AB5678
Driver: Suresh Patil
EPA ID: HWM-2024-005678`
  },
];

async function testPass1(text, classification, context) {
  try {
    const result = await discoverActivitiesPass1(text, classification, context);
    return { success: true, count: result.activities.length, activities: result.activities };
  } catch (e) {
    return { success: false, error: e.message };
  }
}

async function main() {
  console.log('=== Debug Pass 1 All Document Types ===\n');

  await aiModelGateway.initialize();

  const context = {
    organizationId: '00000000-0000-0000-0000-000000000001',
    userId: '00000000-0000-0000-0000-000000000002',
  };

  for (const tc of testCases) {
    console.log(`\n=== Testing ${tc.name} ===`);
    
    const classification = {
      documentType: tc.name.split(' ')[0],
      confidence: 0.9,
      confidenceBand: 'high',
      extractionStrategy: 'TEXT',
      extractionMethod: 'SEMANTIC_LLM',
      alternatives: [],
      ambiguityFlags: [],
      negativeEvidence: [],
      positiveEvidence: [],
      metadata: { classifierVersion: 'test', modelType: 'test', featuresUsed: [] }
    };

    const result = await testPass1(tc.text, classification, context);
    
    if (result.success) {
      console.log(`  Activities found: ${result.count}`);
      for (const a of result.activities) {
        console.log(`  - ${a.candidateId}: ${a.activityHint} (conf: ${a.confidence})`);
        console.log(`    evidence: ${a.evidence.text.substring(0, 80)}...`);
        console.log(`    quantity: ${a.candidateFields.quantity?.value} ${a.candidateFields.quantity?.unit}`);
      }
    } else {
      console.log(`  ERROR: ${result.error}`);
      if (result.error.includes('Raw:')) {
        console.log(`  Raw: ${result.error.split('Raw: ')[1]?.substring(0, 500)}`);
      }
    }
    
    await new Promise(r => setTimeout(r, 2000));
  }
}

main().catch(console.error);