import 'dotenv/config';
import { aiModelGateway } from '../../services/ai/modelGateway.mts';

process.env.AI_MOCK_PROVIDER = 'false';

async function main() {
  console.log('Starting test...');
  
  try {
    console.log('Initializing gateway...');
    await aiModelGateway.initialize();
    console.log('Gateway initialized');
    
    console.log('Calling generate...');
    const result = await aiModelGateway.generate(
      [{ role: 'user', content: 'Say hello in JSON format: {"message": "hello"}' }],
      { 
        temperature: 0.1, 
        maxTokens: 100, 
        responseFormat: { type: 'json_object' }, 
        routingDecision: 'llm', 
        organizationId: 'test', 
        userId: 'test' 
      }
    );
    console.log('Result:', result.content);
    console.log('Parsed:', result.parsed);
    console.log('Provider:', result.provider);
    console.log('Telemetry:', result.telemetry);
  } catch (e) {
    console.error('Error:', e.message);
    console.error(e.stack);
  }
  
  console.log('Test complete');
}

main();