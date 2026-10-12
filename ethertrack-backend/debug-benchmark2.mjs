import 'dotenv/config';
import { FactorResolutionService } from './src/services/factorResolutionService.ts';

async function check() {
  try {
    await FactorResolutionService.initialize();
    
    const activities = [
      { activity: 'LPG_COMBUSTION', unit: 'kg', geography: 'IN', date: '2024-08-12', scope: 1 },
      { activity: 'UPSTREAM_TRANSPORT', unit: 'shipment', geography: 'IN', date: '2024-08-28', scope: 3 },
      { activity: 'BUSINESS_TRAVEL', unit: 'pkm', geography: 'IN', date: '2024-08-15', scope: 3 },
      { activity: 'REFRIGERANT_R410A', unit: 'kg', geography: 'IN', date: '2024-08-12', scope: 1 },
      { activity: 'DIESEL_COMBUSTION', unit: 'L', geography: 'IN', date: '2024-08-18', scope: 1 },
      { activity: 'COAL_COMBUSTION', unit: 'tonne', geography: 'IN', date: '2024-08-10', scope: 1 },
      { activity: 'GRID_ELECTRICITY', unit: 'kWh', geography: 'IN', date: '2024-08-31', scope: 2 },
      { activity: 'GRID_ELECTRICITY', unit: 'kWh', geography: 'IN', date: '2024-08-31', scope: 2 },
      { activity: 'DIESEL_COMBUSTION', unit: 'L', geography: 'IN', date: '2024-08-18', scope: 1 },
    ];
    
    for (const act of activities) {
      try {
        const result = await FactorResolutionService.resolveFactor({
          activityType: act.activity,
          geography: act.geography,
          unit: act.unit,
          calculationDate: act.date,
          scope: act.scope
        });
        
        console.log(`${act.activity} (scope=${act.scope}, geo=${act.geography}, unit=${act.unit}): ${result.success ? 'RESOLVED' : 'FAILED'} - ${result.error || result.factor?.factorCode}`);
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