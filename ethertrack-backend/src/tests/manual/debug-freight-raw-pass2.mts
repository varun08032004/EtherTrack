import 'dotenv/config';
import { aiModelGateway } from '../../services/ai/modelGateway.mts';
import { scanInput } from '../../services/ai/modelSecurity.ts';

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

// Simulated Pass 1 candidate (from raw test)
const candidate = {
  candidateId: "A1",
  activityHint: "freight_transport",
  confidence: 0.95,
  evidence: {
    text: "DESCRIPTION OF SERVICES:\nFreight Transportation Services - Mumbai to Pune\nShipment Details:\n  Origin: Mumbai (Bhiwandi Warehouse)\n  Destination: Pune (MIDC Plant)\n  Distance: 1,420 km\n  Weight: 25,000 kg (25 tonnes)\n  Shipments: 1",
    page: 1,
    section: "Services",
    startChar: 538,
    endChar: 756
  },
  candidateFields: {
    quantity: { value: "1", unit: "shipment", rawText: "Shipments: 1" },
    date: { value: "2024-08-15", rawText: "Date: 15-Aug-2024" },
    supplier: { value: "Blue Dart Express Ltd", rawText: "Blue Dart Express Ltd." },
    facility: { value: "Pune Plant", rawText: "SHIP TO: Pune" },
    scope: 3
  },
  pageNumbers: [1],
  requiresExtraction: true
};

const PASS2_SYSTEM_PROMPT = `You are EtherTrack's Carbon Intelligence AI. Extract DETAILED field values for ONE specific carbon activity.

TARGET ACTIVITY: ${candidate.activityHint}
EVIDENCE SPAN: "${candidate.evidence.text}"
PAGE: ${candidate.evidence.page || 'unknown'}

CRITICAL RULES - EVIDENCE REQUIREMENT:
1. Extract ONLY information SUPPORTED BY EVIDENCE in the provided text.
2. EVERY field MUST have explicit evidence from the source text.
3. If a field cannot be grounded in evidence, set value to null and confidence to 0.
4. NEVER calculate CO2e, emission factors, factor versions, or calculation hashes.
5. NEVER perform authoritative unit conversions - extract the ORIGINAL unit.
6. Preserve Indian number formats (1,25,430; 12.5 lakh; 2.45 KL) in raw text.
7. Return ONLY valid JSON matching the specified schema. NO explanatory text, NO markdown, NO prose.

EVIDENCE REQUIREMENT - EVERY FIELD MUST HAVE:
- quantity: explicit number + unit in source text
- unit: explicit unit in source text
- activityDate: explicit date in source text
- supplier: explicit supplier name in source text
- facility: explicit facility name in source text
- geography/region/city: explicit location in source text
- scope: explicit scope indicator or clear from context
- category: explicit category or clearly inferrable from activity type

FIELDS WITHOUT EVIDENCE MUST BE: null value, confidence 0, evidence: "NO_EVIDENCE"

ACTIVITY TYPE DISTINCTION GUIDANCE:
- UPSTREAM_TRANSPORT: Freight, logistics, shipping, tonne-km, shipment COUNT, courier, lorry receipt. EXTRACT: number of shipments (not weight)
- BUSINESS_TRAVEL_AIR: Flight, air travel, airline, sector, airport codes (BOM-DEL)
- BUSINESS_TRAVEL_RAIL: Train, rail, railway, IRCTC, passenger-km
- BUSINESS_TRAVEL_ROAD: Taxi, cab, car rental, employee vehicle, km
- COAL_COMBUSTION: Coal, steam coal, thermal coal, G11, MT, tonne, calorific value
- REFRIGERANT_R410A: Refrigerant, R-410A, R-32, R-22, gas top-up, HVAC, kg
- ROAD_FREIGHT: Lorry, truck, freight, tonne-km, lorry receipt
- BUSINESS_TRAVEL_RAIL: Railway, train, IRCTC, passenger-km
- GRID_ELECTRICITY: kWh, MWh, units, DISCOM, meter reading, contract demand
- DIESEL_COMBUSTION: Diesel, HSD, high speed diesel, litres, KL
- LPG_COMBUSTION: LPG, liquefied petroleum gas, cylinder, kg
- NATURAL_GAS_COMBUSTION: PNG, CNG, SCM, Nm3, piped natural gas
- STEAM_PURCHASED: Steam, process steam, tonne, MWh, bar

FACILITY EXTRACTION: Look for "Facility:", "Plant:", "Site:", "Location:", "Address:", meter number, consumer number

Output schema:
{
  "candidateId": "A1",
  "activityType": "UPSTREAM_TRANSPORT",
  "quantity": {"value": 1, "unit": "shipment", "confidence": 0.95, "evidence": "Shipments: 1"},
  "unit": {"value": "shipment", "confidence": 0.95, "evidence": "Shipments: 1"},
  "activityDate": {"value": "2024-08-15", "confidence": 0.9, "evidence": "Date: 15-Aug-2024"},
  "supplier": {"value": "Blue Dart Express Ltd", "confidence": 0.95, "evidence": "Blue Dart Express Ltd"},
  "facility": {"value": "Pune Plant", "confidence": 0.8, "evidence": "SHIP TO: Pune"},
  "geography": {"value": "INDIA", "confidence": 0.9, "evidence": "Mumbai to Pune"},
  "region": {"value": "MAHARASHTRA", "confidence": 0.8, "evidence": "State: Maharashtra"},
  "city": {"value": "PUNE", "confidence": 0.8, "evidence": "Pune"},
  "scope": {"value": 3, "confidence": 0.95, "evidence": "Freight transport"},
  "category": {"value": "TRANSPORT", "confidence": 0.9, "evidence": "Freight transport"},
  "extractionConfidence": 0.9,
  "warnings": [],
  "evidenceSpans": [
    {"field": "quantity", "text": "Shipments: 1", "location": "services"},
    {"field": "unit", "text": "Shipments: 1", "location": "services"},
    {"field": "activityDate", "text": "Date: 15-Aug-2024", "location": "header"},
    {"field": "supplier", "text": "Blue Dart Express Ltd", "location": "header"},
    {"field": "facility", "text": "SHIP TO: Pune", "location": "ship_to"},
    {"field": "geography", "text": "Mumbai to Pune", "location": "services"},
    {"field": "region", "text": "Maharashtra", "location": "bill_to"},
    {"field": "city", "text": "Pune", "location": "ship_to"},
    {"field": "scope", "text": "Freight transport", "location": "services"},
    {"field": "category", "text": "Freight transport", "location": "services"}
  ]
}`;

async function runRawPass2() {
  console.log('=== RAW PASS 2 DEBUG ===\n');
  
  const messages = [
    { role: 'system', content: PASS2_SYSTEM_PROMPT },
    { role: 'user', content: GOLD_FREIGHT_002 },
    { role: 'assistant', content: '{' }
  ];

  console.log('--- Sending to Nemotron ---');
  const securityScan = scanInput({ messages, metadata: {} });
  if (!securityScan.safe) {
    console.error('Security scan failed:', securityScan.threats);
    return;
  }

  const result = await aiModelGateway.generate(
    messages,
    {
      temperature: 0.1,
      maxTokens: 4096,
      routingDecision: 'llm',
      organizationId: 'org-ethertrack-demo',
      userId: 'user-debug',
    }
  );

  console.log('\n--- RAW MODEL RESPONSE ---');
  console.log(result.content);
  console.log('\n--- USAGE ---');
  console.log('Input tokens:', result.usage?.promptTokens);
  console.log('Output tokens:', result.usage?.completionTokens);
  console.log('Latency:', result.latencyMs, 'ms');

  // Save raw response
  const fs = await import('fs');
  const path = await import('path');
  const debugDir = path.join(process.cwd(), 'debug-output', 'gold-freight-002-raw-pass2');
  fs.mkdirSync(debugDir, { recursive: true });
  fs.writeFileSync(path.join(debugDir, '01_raw_response.txt'), result.content || '');
  fs.writeFileSync(path.join(debugDir, '02_prompt.txt'), JSON.stringify(messages, null, 2));
  console.log('\nDebug output saved to:', debugDir);
}

runRawPass2().catch(console.error);