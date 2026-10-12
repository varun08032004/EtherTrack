import 'dotenv/config';
import { aiModelGateway } from '../../services/ai/modelGateway.mts';

process.env.AI_MOCK_PROVIDER = 'false';

async function main() {
  console.log('Starting test...');
  
  try {
    console.log('Initializing gateway...');
    await aiModelGateway.initialize();
    console.log('Gateway initialized');
    
    const systemPrompt = 'You are a carbon activity extractor. Extract data and return ONLY valid JSON.';
    const userPrompt = `Extract electricity consumption from this document. Return ONLY valid JSON.

Document:
Invoice No: MSEDCL-2024-001
Supplier: MSEDCL
Date: 15/08/2024
Billing Period: 01/08/2024 - 31/08/2024
Consumption: 12,500 kWh
Facility: Pune Plant
Address: Mumbai, Maharashtra
State: Maharashtra

JSON format:
{
  "candidateId": "A1",
  "activityType": "GRID_ELECTRICITY",
  "quantity": {"value": 0, "unit": "kWh", "confidence": 0.0, "evidence": "string"},
  "unit": {"value": "kWh", "confidence": 0.0, "evidence": "string"},
  "activityDate": {"value": "2024-08-31", "confidence": 0.0, "evidence": "string"},
  "supplier": {"value": "MSEDCL", "confidence": 0.0, "evidence": "string"},
  "facility": {"value": "Pune Plant", "confidence": 0.0, "evidence": "string"},
  "geography": {"value": "INDIA", "confidence": 0.0, "evidence": "string"},
  "region": {"value": "MAHARASHTRA", "confidence": 0.0, "evidence": "string"},
  "city": {"value": "PUNE", "confidence": 0.0, "evidence": "string"},
  "scope": {"value": 2, "confidence": 0.0, "evidence": "string"},
  "category": {"value": "Purchased Electricity", "confidence": 0.0, "evidence": "string"},
  "extractionConfidence": 0.0,
  "warnings": [],
  "evidenceSpans": []
}`;

    console.log('Calling generate...');
    const result = await aiModelGateway.generate(
      [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }],
      { 
        temperature: 0.1, 
        maxTokens: 2048, 
        responseFormat: { type: 'json_object' }, 
        routingDecision: 'llm', 
        organizationId: 'test', 
        userId: 'test' 
      }
    );
    console.log('Result:', result.content);
    console.log('Parsed:', result.parsed);
    console.log('Provider:', result.provider);
  } catch (e) {
    console.error('Error:', e.message);
    console.error(e.stack);
  }
  
  console.log('Test complete');
}

main().catch(e => { console.error('Fatal:', e.message); });