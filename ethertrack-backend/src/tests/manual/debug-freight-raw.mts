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

const PASS1_SYSTEM_PROMPT = `You are EtherTrack's Carbon Intelligence AI. Your task is to DISCOVER carbon-relevant activities in enterprise documents.

CRITICAL RULES - ACTIVITY EXISTENCE GATE:
1. ONLY identify activities with EXPLICIT, MEASURABLE EVIDENCE in the source text.
2. An activity MUST have: (a) explicit quantity with unit, (b) clear activity type indication, (c) measurable unit.
3. Do NOT invent activities that are merely common, expected, or implied by document type.
4. Do NOT create activities from: metadata, headers, footers, totals, subtotals, taxes, discounts, payment terms.
5. Do NOT create activities from: document metadata, invoice numbers, dates, payment terms, contact info.
6. Every activity candidate MUST cite exact source text evidence with character positions.
7. Reject: GST amounts, tax lines, totals, subtotals, payment terms, invoice numbers, contact info.
8. Reject: document headers, footers, page numbers, page headers/footers.
9. Return ONLY valid JSON matching the specified schema. NO explanatory text, NO markdown, NO prose.

DOCUMENT TYPE HINTS:
- FREIGHT_INVOICE: Contains "freight", "transport", "logistics", "tonne-km", "shipment", "courier", "lorry receipt". EXTRACT: shipment COUNT (not weight)

ACTIVITY HINTS - ONLY THESE ARE VALID:
- freight_transport: Freight, logistics, tonne-km, shipment COUNT (not weight)

EXPLICIT REJECTION LIST - NEVER CREATE ACTIVITIES FOR:
- gst, cgst, sgst, igst, tax, tax amount, taxable value
- total, subtotal, grand total, invoice total, amount, amount payable
- invoice number, invoice date, due date, payment terms
- gstin, gst no, gst number, pan, pan number, hsn, sac
- meter number, consumer number, contract demand
- billing period, billing cycle, meter reading, current reading, previous reading
- payment, payment due, due date, bank details, ifsc, account
- contact, phone, email, address, pin code, state code
- page, page number, page of, continuation, continued
- header, footer, page header, page footer, letterhead
- terms, conditions, terms and conditions, late payment, penalty
- discount, discount amount, round off, rounding, adjustment

FREIGHT/LOGISTICS HARDENING - CRITICAL:
- A freight invoice with ONE shipment record = ONE activity (UPSTREAM_TRANSPORT)
- NEVER create separate activities for: freight charges, handling charges, fuel surcharge, toll charges, insurance, loading/unloading, detention, documentation fees
- A single "shipment" field = ONE activity (count shipments, not line items)
- Line items for: weight, distance, rate, fuel surcharge, toll = SAME activity
- Only MULTIPLE distinct shipments (different dates, origins, destinations) = multiple activities
- Document sections like "Freight Charges", "Surcharges", "Taxes" are NOT separate activities
- "Weight: 25 tonnes, Distance: 1,420 km" = ONE activity (calculate tkm internally, not extract)
- "Shipments: 1" = ONE activity (count = 1 shipments)

Output schema:
{
  "activities": [
    {
      "candidateId": "A1",
      "activityHint": "freight_transport",
      "confidence": 0.0-1.0,
      "evidence": {
        "text": "exact text span from document showing this activity",
        "page": 1,
        "section": "Services",
        "startChar": 150,
        "endChar": 320
      },
      "candidateFields": {
        "quantity": {"value": "1", "unit": "shipment", "rawText": "Shipments: 1"},
        "date": {"value": "2024-08-15", "rawText": "Date: 15-Aug-2024"},
        "supplier": {"value": "Blue Dart Express Ltd", "rawText": "Blue Dart Express Ltd"},
        "facility": {"value": "Pune Plant", "rawText": "SHIP TO: Pune"},
        "scope": 3
      },
      "pageNumbers": [1],
      "requiresExtraction": true
    }
  ],
  "documentStructure": {
    "totalPages": 1,
    "hasTables": false,
    "sections": [
      {"name": "Services", "pageRange": [1, 1], "textPreview": "Freight Transportation Services..."}
    ]
  },
  "warnings": []
}`;

async function runRawPass1() {
  console.log('=== RAW PASS 1 DEBUG ===\n');
  
  const messages = [
    { role: 'system', content: PASS1_SYSTEM_PROMPT },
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
      organizationId: 'org-debug',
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
  const debugDir = path.join(process.cwd(), 'debug-output', 'gold-freight-002-raw');
  fs.mkdirSync(debugDir, { recursive: true });
  fs.writeFileSync(path.join(debugDir, '01_raw_response.txt'), result.content || '');
  fs.writeFileSync(path.join(debugDir, '02_prompt.txt'), JSON.stringify(messages, null, 2));
  console.log('\nDebug output saved to:', debugDir);
}

runRawPass1().catch(console.error);