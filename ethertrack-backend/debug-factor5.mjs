import 'dotenv/config';
import { FactorResolutionService } from './src/services/factorResolutionService.ts';

async function check() {
  try {
    await FactorResolutionService.initialize();
    
    const result = await FactorResolutionService.resolveFactor({
      activityType: 'DIESEL_COMBUSTION',
      geography: 'IN',
      unit: 'L',
      calculationDate: '2024-08-18',
      scope: 1
    });
    
    console.log('Result:', JSON.stringify(result, null, 2));
  } catch(e) { console.error(e); }
}

check();