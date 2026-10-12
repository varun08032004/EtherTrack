import 'dotenv/config';
import { aiModelGateway } from '../../services/ai/modelGateway.mts';

async function main() {
  console.log('=== Raw Model Response Test - Freight ===\n');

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
      "activityHint": "freight_transport",
      "confidence": 0.9,
      "evidence": {
        "text": "exact text from document",
        "page": 1,
        "section": "section name",
        "startChar": 150,
        "endChar": 320
      },
      "candidateFields": {
        "quantity": {"value": 375, "unit": "tonne-km", "rawText": "Distance: 150 km, Weight: 2.5 tonnes"},
        "date": {"value": "2024-08-15", "rawText": "Date: 15-Aug-2024"},
        "supplier": {"value": "Blue Dart Express Ltd.", "rawText": "Blue Dart Express Ltd."},
        "facility": {"value": "Mumbai to Pune", "rawText": "From: Mumbai (BOM) To: Pune (PNQ)"},
        "scope": 3
      },
      "pageNumbers": [1],
      "requiresExtraction": true
    }
  ],
  "documentStructure": {
    "totalPages": 1,
    "hasTables": false,
    "sections": ["Invoice"]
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