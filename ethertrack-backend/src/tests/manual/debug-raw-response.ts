import 'dotenv/config';
import { aiModelGateway } from '../../services/ai/modelGateway.mts';

async function main() {
  console.log('=== Raw Model Response Test ===\n');

  await aiModelGateway.initialize();

  const testText = `Blue Dart Express Ltd.
Invoice No: BD/2024-25/001254
Date: 15-Aug-2024
Freight Charges - Road Transport
From: Mumbai (BOM) To: Pune (PNQ)
Distance: 150 km
Weight: 2.5 tonnes
Rate per tonne-km: Rs 3.50
Freight Amount: Rs 1,312.50
Shipments: 1`;

  const systemPrompt = `You are EtherTrack's Carbon Intelligence AI. Your task is to DISCOVER carbon-relevant activities in enterprise documents.

CRITICAL RULES:
1. ONLY identify activities with EXPLICIT, MEASURABLE EVIDENCE in the source text.
2. An activity MUST have: (a) explicit quantity with unit, (b) clear activity type indication, (c) measurable unit.
3. Do NOT invent activities that are merely common, expected, or implied by document type.
4. Return ONLY valid JSON matching the schema.

Output schema:
{
  "activities": [
    {
      "candidateId": "A1",
      "activityHint": "electricity_consumption|diesel_combustion|petrol_combustion|lpg_combustion|natural_gas_combustion|freight_transport|business_travel|waste_disposal|refrigerant_leakage|purchased_goods|purchased_heat|coal_combustion|other",
      "confidence": 0.0-1.0,
      "evidence": {
        "text": "exact text span from document",
        "page": 1,
        "section": "section name",
        "startChar": 150,
        "endChar": 320
      },
      "candidateFields": {
        "quantity": {"value": "125430", "unit": "kWh", "rawText": "1,25,430 kWh"},
        "date": {"value": "2026-07-31", "rawText": "Billing Period: 01/07/2026 - 31/07/2026"},
        "supplier": {"value": "MSEDCL", "rawText": "MSEDCL"},
        "facility": {"value": "Pune Plant", "rawText": "Facility: Pune Manufacturing Plant"},
        "scope": 2
      },
      "pageNumbers": [1],
      "requiresExtraction": true
    }
  ],
  "documentStructure": {
    "totalPages": 2,
    "hasTables": true,
    "sections": []
  },
  "warnings": []
}`;

  console.log('Testing with freight invoice...\n');

  try {
    const result = await aiModelGateway.generate(
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: `Extract activities from this document:\n\n${testText}` }
      ],
      {
        temperature: 0.1,
        maxTokens: 4096,
        responseFormat: { type: 'json_object' },
        routingDecision: 'llm',
        organizationId: '00000000-0000-0000-0000-000000000001',
        userId: '00000000-0000-0000-0000-000000000002',
      }
    );

    console.log('\n=== RAW RESPONSE ===');
    console.log(result.content?.substring(0, 2000));
    console.log('\n=== PARSED ===');
    console.log(JSON.stringify(result.parsed, null, 2));
  } catch (e) {
    console.error('ERROR:', e.message);
    if (e.message.includes('Raw:')) {
      console.log('Raw:', e.message.split('Raw: ')[1]?.substring(0, 1000));
    }
  }
}

main().catch(console.error);