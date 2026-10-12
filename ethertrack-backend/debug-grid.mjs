import 'dotenv/config';
import { FactorResolutionService } from './src/services/factorResolutionService.ts';

async function check() {
  try {
    await FactorResolutionService.initialize();
    
    // Test GRID_ELECTRICITY
    const result = await FactorResolutionService.resolveFactor({
      activityType: 'GRID_ELECTRICITY',
      geography: 'IN',
      unit: 'kWh',
      calculationDate: '2024-08-31',
      scope: 2
    });
    
    console.log('GRID_ELECTRICITY Result:', JSON.stringify(result, null, 2));
  } catch(e) { console.error(e); }
}

check();