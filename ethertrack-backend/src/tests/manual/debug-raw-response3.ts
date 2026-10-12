import 'dotenv/config';
import { aiModelGateway } from '../../services/ai/modelGateway.mts';
import { scanInput } from '../../services/ai/modelSecurity';
import { extractAndParseJSON } from '../../services/ingestion/ai/quantityNormalizer';
import { PASS1_SYSTEM_PROMPT } from '../../services/ingestion/ai/prompts';

async function main() {
  console.log('=== Debug Pass 1 Direct with Current Prompt ===\n');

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

  console.log('System prompt length:', PASS1_SYSTEM_PROMPT.length);
  console.log('--- System Prompt (last 800 chars) ---');
  console.log(PASS1_SYSTEM_PROMPT.substring(PASS1_SYSTEM_PROMPT.length - 800));

  const securityScan = scanInput({
    messages: [
      { role: 'system', content: PASS1_SYSTEM_PROMPT },
      { role: 'user', content: testText }
    ],
    metadata: {}
  });

  console.log('\nSecurity scan:', securityScan.safe);

  const result = await aiModelGateway.generate(
    [
      { role: 'system', content: PASS1_SYSTEM_PROMPT },
      { role: 'user', content: testText }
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

  let parsed: unknown = null;
  if (result.content) {
    parsed = extractAndParseJSON(result.content);
  }

  console.log('\n=== PARSED ===');
  console.log(JSON.stringify(parsed, null, 2));
}

main().catch(console.error);