import 'dotenv/config';
import { FactorResolutionService } from '../../../src/services/factorResolutionService.js';

async function main() {
  console.log('=== Testing BUSINESS_TRAVEL_AIR ===');
  const result1 = await FactorResolutionService.resolveFactor({ 
    activityType: 'BUSINESS_TRAVEL_AIR', 
    geography: 'INDIA', 
    scope: 3, 
    calculationDate: '2024-06-24', 
    unit: 'pkm' 
  });
  console.log(JSON.stringify(result1, null, 2));

  console.log('\n=== Testing UPSTREAM_TRANSPORT (shipment) ===');
  const result2 = await FactorResolutionService.resolveFactor({ 
    activityType: 'UPSTREAM_TRANSPORT', 
    geography: 'INDIA', 
    scope: 3, 
    calculationDate: '2024-06-24', 
    unit: 'shipment' 
  });
  console.log(JSON.stringify(result2, null, 2));

  console.log('\n=== Testing UPSTREAM_TRANSPORT (tkm) ===');
  const result3 = await FactorResolutionService.resolveFactor({ 
    activityType: 'UPSTREAM_TRANSPORT', 
    geography: 'INDIA', 
    scope: 3, 
    calculationDate: '2024-06-24', 
    unit: 'tkm' 
  });
  console.log(JSON.stringify(result3, null, 2));
}

main().catch(console.error);