import { test } from 'node:test';
import assert from 'node:assert';
import { aiModelGateway } from '../../services/ai/modelGateway.mts';

const systemPrompt = `You are EtherTrack's Carbon Intelligence AI. Extract structured carbon activity data from enterprise documents.

CRITICAL RULES:
1. NEVER calculate or output authoritative CO2e values.
2. NEVER invent emission factors, factor versions, methodology versions, or calculation hashes.
3. ONLY extract information explicitly present in the source document with clear evidence.
4. If a field cannot be grounded in source evidence, set value to null and confidence to low.
5. Return ONLY valid JSON matching the specified schema.`;

const fixture = 'TNEB Electricity Bill\n' +
  'Consumer No: 1234567890\n' +
  'Meter No: 9876543210\n' +
  'Billing Period: August 2024\n' +
  'Current Reading: 12500\n' +
  'Previous Reading: 10000\n' +
  'Consumption: 2,500 units\n' +
  'Contract Demand: 50 KVA\n' +
  'Energy Charges: Rs 15000\n' +
  'Demand Charges: Rs 5000\n' +
  'Total Amount: Rs 25000\n' +
  'Address: 123 Industrial Estate, Chennai, Tamil Nadu, India\n' +
  'GSTIN: 33AAACT1234A1Z5\n';

await test('AI Live Test - Electricity Bill', async () => {
  await aiModelGateway.initialize();

  const health = aiModelGateway.getHealthStatus();
  const healthyProviders = health.filter(h => h.status === 'healthy');

  if (healthyProviders.length === 0) {
    console.log('[AI Live Test] LIVE_AI_TEST_SKIPPED');
    console.log('Reason: AI_PROVIDER_NOT_CONFIGURED');
    return;
  }

  const systemPrompt = `You are EtherTrack's Carbon Intelligence AI. Extract structured carbon activity data from enterprise documents.

CRITICAL RULES:
1. NEVER calculate or output authoritative CO2e values.
2. NEVER invent emission factors, factor versions, methodology versions, or calculation hashes.
3. ONLY extract information explicitly present in the source document with clear evidence.
4. If a field cannot be grounded in source evidence, set value to null and confidence to low.
5. Return ONLY valid JSON matching the specified schema.`;

  const fixtureText = 'TNEB Electricity Bill\n' +
    'Consumer No: 1234567890\n' +
    'Meter No: 9876543210\n' +
    'Billing Period: August 2024\n' +
    'Current Reading: 12500\n' +
    'Previous Reading: 10000\n' +
    'Consumption: 2,500 units\n' +
    'Contract Demand: 50 KVA\n' +
    'Energy Charges: Rs 15000\n' +
    'Demand Charges: Rs 5000\n' +
    'Total Amount: Rs 25000\n' +
    'Address: 123 Industrial Estate, Chennai, Tamil Nadu, India\n' +
    'GSTIN: 33AAACT1234A1Z5\n';

  await aiModelGateway.initialize();

  const result = await aiModelGateway.generate(
    [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: 'Extract carbon activity data from this document:\n\n' + fixtureText }
    ],
    {
      responseFormat: { type: 'json_object' },
      temperature: 0.1,
      maxTokens: 4096,
      routingDecision: 'llm',
      organizationId: '00000000-0000-0000-0000-000000000001',
      userId: '00000000-0000-0000-0000-000000000002',
    }
  );

  console.log('Provider:', result.provider);
  console.log('Latency:', result.telemetry.latencyMs, 'ms');
  console.log('Input tokens:', result.telemetry.inputTokens);
  console.log('Output tokens:', result.telemetry.outputTokens);

  if (result.parsed) {
    const output = result.parsed;
    console.log('Document type:', output.documentClassification?.documentType, '(conf:', (output.documentClassification?.confidence * 100).toFixed(1) + '%)');
    console.log('Activities found:', output.activities?.length || 0);
    console.log('Overall confidence:', (output.confidence?.overall * 100).toFixed(1) + '%');
    console.log('Confidence band:', output.confidence?.confidenceBand);

    if (output.documentClassification?.documentType === 'ELECTRICITY_BILL') {
      console.log('Document type matches expected');
    } else {
      throw new Error('Document type mismatch: got ' + output.documentClassification?.documentType + ', expected ELECTRICITY_BILL');
    }
  } else {
    throw new Error('Failed to parse JSON response: ' + result.content.substring(0, 200));
  }
});