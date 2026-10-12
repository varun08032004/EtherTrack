import 'dotenv/config';
import { CategoryResolutionService } from '../../services/categoryResolutionService.ts';

async function check() {
  try {
    await CategoryResolutionService.initialize();
    
    // Test single case with debug
    const result = await CategoryResolutionService.resolveCategory({
      activityDescription: 'Electricity bill from MSEDCL for 125430 kWh',
      unit: 'kWh',
      supplier: 'MSEDCL',
      geography: 'IN',
      scope: 2
    });
    
    console.log('Result:', JSON.stringify(result, null, 2));
  } catch(e) { console.error(e); }
}

check();