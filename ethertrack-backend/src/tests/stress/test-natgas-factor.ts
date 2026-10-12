import 'dotenv/config';
import { FactorResolutionService } from '../../../src/services/factorResolutionService.js';

async function main() {
  console.log('=== Testing NATURAL_GAS_COMBUSTION factor resolution ===');
  
  const result = await FactorResolutionService.resolveFactor({ 
    activityType: 'NATURAL_GAS_COMBUSTION', 
    geography: 'INDIA', 
    scope: 1, 
    calculationDate: '2024-02-24', 
    unit: 'SCM' 
  });
  console.log(JSON.stringify(result, null, 2));
  
  // Also test with Nm³
  console.log('\n=== Testing with Nm³ ===');
  const result2 = await FactorResolutionService.resolveFactor({ 
    activityType: 'NATURAL_GAS_COMBUSTION', 
    geography: 'INDIA', 
    scope: 1, 
    calculationDate: '2024-02-24', 
    unit: 'Nm³' 
  });
  console.log(JSON.stringify(result2, null, 2));
}

main().catch(console.error);