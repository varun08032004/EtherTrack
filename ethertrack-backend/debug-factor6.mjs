import 'dotenv/config';
import { FactorResolutionService } from './src/services/factorResolutionService.ts';

async function check() {
  try {
    await FactorResolutionService.initialize();
    
    const activities = [
      { activity: 'LPG_COMBUSTION', unit: 'kg', geography: 'IN', date: '2024-08-12' },
      { activity: 'UPSTREAM_TRANSPORT', unit: 'shipment', geography: 'IN', date: '2024-08-28' },
      { activity: 'BUSINESS_TRAVEL', unit: 'pkm', geography: 'IN', date: '2024-08-15' },
      { activity: 'REFRIGERANT_R410A', unit: 'kg', geography: 'IN', date: '2024-08-12' },
      { activity: 'DIESEL_COMBUSTION', unit: 'L', geography: 'IN', date: '2024-08-18' },
      { activity: 'COAL_COMBUSTION', unit: 'tonne', geography: 'IN', date: '2024-08-10' },
      { activity: 'GRID_ELECTRICITY', unit: 'kWh', geography: 'IN', date: '2024-08-31' },
      { activity: 'GRID_ELECTRICITY', unit: 'kWh', geography: 'IN', date: '2024-08-31' },
      { activity: 'DIESEL_COMBUSTION', unit: 'L', geography: 'IN', date: '2024-08-18' },
    ];
    
    for (const act of activities) {
      try {
        const result = await FactorResolutionService.resolveFactor({
          activityType: act.activity,
          geography: act.geography,
          unit: act.unit,
          calculationDate: act.date,
          scope: 1
        });
        
        console.log(`${act.activity} (${act.unit}): ${result.success ? 'RESOLVED' : 'FAILED'} - ${result.error || result.factor?.factorCode}`);
        if (result.factor) {
          console.log(`  Factor: ${result.factor.factorCode} (${result.factor.unitDenominator}), Geo: ${result.factor.geography}`);
        }
      } catch (e) {
        console.error(`${act.activity}: ERROR - ${e.message}`);
      }
    }
  } catch(e) { console.error(e); }
}

check();